import { Crosshair, TriangleAlert, Trash2 } from 'lucide-react'
import { modelName } from '../speakers/library'
import {
  MAX_POWER_W,
  MIN_POWER_W,
  findModel,
  isValidPowerW,
  type PlacedSpeaker,
  type RoomAction,
  type RoomState,
  type SpeakerRole,
} from '../state/room'
import { delayRows } from '../state/report'
import { NumberField } from './NumberField'
import { heightError } from './validation'
import { displayName, formatMs, formatW } from './format'

interface Props {
  state: RoomState
  speaker: PlacedSpeaker | undefined
  dispatch: (a: RoomAction) => void
}

function powerError(n: number): string | null {
  return isValidPowerW(n) ? null : `Use ${MIN_POWER_W} to ${MAX_POWER_W} W`
}

export function SelectedSpeaker({ state, speaker, dispatch }: Props) {
  if (!speaker) {
    return (
      <section className="panel">
        <h2>Selected speaker</h2>
        <p className="hint">
          Select a speaker or listener in the room to change it. Speakers have a model, power,
          height and position; listeners have a position and ear height.
        </p>
      </section>
    )
  }
  const { id } = speaker
  const model = findModel(state, speaker.modelId)
  const overRated = model !== undefined && speaker.powerW > model.powerContinuousW
  const activeListener = state.listeners.find((l) => l.id === state.activeListenerId)
  const delay = speaker.role === 'delay' ? delayRows(state).find((r) => r.speakerId === id) : undefined

  return (
    <section className="panel" aria-label={`Selected: ${displayName(speaker.name)}`}>
      <h2>Selected: {displayName(speaker.name)}</h2>
      <div className="field">
        <label htmlFor="speaker-name">Name</label>
        <input
          id="speaker-name"
          type="text"
          value={speaker.name}
          onChange={(e) => dispatch({ type: 'renameSpeaker', id, name: e.target.value })}
        />
      </div>

      <div className="field">
        <label htmlFor="speaker-model">Model</label>
        <select
          id="speaker-model"
          value={speaker.modelId}
          aria-invalid={model ? undefined : true}
          onChange={(e) => dispatch({ type: 'setSpeakerModel', id, modelId: e.target.value })}
        >
          {!model && (
            <option value={speaker.modelId} disabled>
              Not in library: {speaker.modelId}
            </option>
          )}
          {state.library.map((m) => (
            <option key={m.id} value={m.id}>
              {modelName(m)}
            </option>
          ))}
        </select>
      </div>
      {model ? (
        <p className="hint">
          {model.sensitivityDb} dB (1 W / 1 m), rated {formatW(model.powerContinuousW)} continuous, max{' '}
          {model.maxSplDb} dB
        </p>
      ) : (
        <p className="warning" role="alert">
          <TriangleAlert size={16} aria-hidden="true" /> This speaker’s model is not in the current
          library. Pick a model.
        </p>
      )}

      <NumberField
        label="Power (W)"
        value={speaker.powerW}
        min={MIN_POWER_W}
        max={MAX_POWER_W}
        step={1}
        validate={powerError}
        onCommit={(powerW) => dispatch({ type: 'setSpeakerPower', id, powerW })}
      />
      {overRated && (
        <p className="warning" role="alert">
          <TriangleAlert size={16} aria-hidden="true" /> {formatW(speaker.powerW)} is over this
          model’s rated {formatW(model.powerContinuousW)} continuous.
        </p>
      )}
      {speaker.powerW === 0 && <p className="hint">0 W means this speaker has no output.</p>}

      <div className="field">
        <label htmlFor="speaker-role">Role</label>
        <select
          id="speaker-role"
          value={speaker.role}
          onChange={(e) => dispatch({ type: 'setSpeakerRole', id, role: e.target.value as SpeakerRole })}
        >
          <option value="main">Main (no delay)</option>
          <option value="delay">Delay (held back)</option>
        </select>
      </div>
      {speaker.role === 'delay' && (
        <>
          <div className="field">
            <label htmlFor="speaker-delay-listener">Work out the delay at</label>
            <select
              id="speaker-delay-listener"
              value={speaker.delayListenerId ?? ''}
              onChange={(e) =>
                dispatch({ type: 'setDelayListener', id, listenerId: e.target.value === '' ? null : e.target.value })
              }
            >
              <option value="">Nearest listener</option>
              {state.listeners.map((l) => (
                <option key={l.id} value={l.id}>
                  {displayName(l.name)}
                </option>
              ))}
            </select>
          </div>
          <p className="hint">
            Delay: <strong>{delay?.result ? formatMs(delay.result.delayMs) : 'not worked out yet'}</strong>
            {delay?.result ? '. The working is under Delay times.' : '. See Delay times for why.'}
          </p>
        </>
      )}

      <NumberField
        label="Aim (°, 0 = up the plan, 90 = right)"
        value={speaker.aimDeg}
        step={5}
        onCommit={(aimDeg) => dispatch({ type: 'setSpeakerAim', id, aimDeg })}
      />
      {activeListener && (
        <button
          type="button"
          className="button"
          onClick={() => dispatch({ type: 'aimAtListener', id, listenerId: activeListener.id })}
        >
          <Crosshair size={16} aria-hidden="true" /> Aim at {displayName(activeListener.name)}
        </button>
      )}
      {model && (
        <p className="hint">
          Covers {model.coverageHorizontalDeg}° across: full level on its aim, 6 dB down at the edge of
          coverage, 12 dB down behind.
        </p>
      )}

      <NumberField
        label="Height (m)"
        value={speaker.heightM}
        step={0.1}
        validate={heightError}
        onCommit={(heightM) => dispatch({ type: 'setSpeakerHeight', id, heightM })}
      />
      <div className="field-row">
        <NumberField
          label="Across, x (m)"
          value={speaker.xM}
          step={0.1}
          onCommit={(xM) => dispatch({ type: 'moveSpeaker', id, xM, yM: speaker.yM })}
        />
        <NumberField
          label="Along, y (m)"
          value={speaker.yM}
          step={0.1}
          onCommit={(yM) => dispatch({ type: 'moveSpeaker', id, xM: speaker.xM, yM })}
        />
      </div>
      <p className="hint">Positions outside the room are moved to the nearest wall.</p>
      <button type="button" className="button danger" onClick={() => dispatch({ type: 'removeSpeaker', id })}>
        <Trash2 size={16} aria-hidden="true" /> Remove speaker
      </button>
    </section>
  )
}
