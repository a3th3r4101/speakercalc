import { Crosshair, Link2, TriangleAlert, Trash2 } from 'lucide-react'
import { modelName } from '../speakers/library'
import {
  LINK_GROUPS,
  MAX_POWER_W,
  MAX_TRIM_DB,
  MIN_POWER_W,
  MIN_TRIM_DB,
  findModel,
  groupMembers,
  isLinkGroup,
  isValidPowerW,
  isValidTrimDb,
  type PlacedSpeaker,
  type RoomAction,
  type RoomState,
  type SpeakerRole,
} from '../state/room'
import { delayRows, isOverRated, speakerEffectivePowerW, trimLimit } from '../state/report'
import { NumberField } from './NumberField'
import { heightError } from './validation'
import { displayName, formatMs, formatTrim, formatW } from './format'
import { TrimButtons } from './TrimButtons'

interface Props {
  state: RoomState
  speaker: PlacedSpeaker | undefined
  dispatch: (a: RoomAction) => void
}

function powerError(n: number): string | null {
  return isValidPowerW(n) ? null : `Use ${MIN_POWER_W} to ${MAX_POWER_W} W`
}

function trimError(n: number): string | null {
  return isValidTrimDb(n) ? null : `Use ${MIN_TRIM_DB} to +${MAX_TRIM_DB} dB`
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
  const overRated = isOverRated(speaker, model)
  const effectiveW = speakerEffectivePowerW(speaker)
  const linked = speaker.linkGroup ? groupMembers(state, speaker.linkGroup).filter((s) => s.id !== id) : []
  const limit = trimLimit([speaker, ...linked])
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
      {speaker.powerW === 0 && <p className="hint">0 W means this speaker has no output.</p>}

      <NumberField
        label="Level trim (dB)"
        value={speaker.trimDb}
        min={MIN_TRIM_DB}
        max={MAX_TRIM_DB}
        step={0.5}
        validate={trimError}
        onCommit={(trimDb) => dispatch({ type: 'setTrim', id, trimDb })}
      />
      <TrimButtons
        label={displayName(speaker.name)}
        onAdjust={(deltaDb) => dispatch({ type: 'adjustTrim', id, deltaDb })}
      />
      {speaker.trimDb !== 0 && speaker.powerW > 0 && (
        <p className="hint">
          Trim {formatTrim(speaker.trimDb)} is the same as driving it with {formatW(effectiveW)}.
        </p>
      )}
      {overRated && (
        <p className="warning" role="alert">
          <TriangleAlert size={16} aria-hidden="true" /> {formatW(effectiveW)}
          {speaker.trimDb !== 0 ? ' (with the trim)' : ''} is over this model’s rated{' '}
          {formatW(model!.powerContinuousW)} continuous.
        </p>
      )}

      <div className="field">
        <label htmlFor="speaker-link">
          <Link2 size={14} aria-hidden="true" /> Link group
        </label>
        <select
          id="speaker-link"
          value={speaker.linkGroup ?? ''}
          onChange={(e) =>
            dispatch({ type: 'setLinkGroup', id, group: isLinkGroup(e.target.value) ? e.target.value : null })
          }
        >
          <option value="">Not linked</option>
          {LINK_GROUPS.map((g) => (
            <option key={g} value={g}>
              Group {g}
            </option>
          ))}
        </select>
      </div>
      {speaker.linkGroup && (
        <p className="hint">
          {linked.length === 0
            ? `Nothing else is in group ${speaker.linkGroup} yet. Put other speakers, main or delay, in it to move them together.`
            : `Trim changes also move ${linked.map((s) => displayName(s.name)).join(', ')} by the same dB.`}
        </p>
      )}
      {linked.length > 0 && (limit.atMax || limit.atMin) && (
        <p className="hint">
          {limit.atMax &&
            `${displayName(limit.atMax.name)} is at the +${MAX_TRIM_DB} dB limit, so group ${speaker.linkGroup} cannot go higher. `}
          {limit.atMin &&
            `${displayName(limit.atMin.name)} is at the ${MIN_TRIM_DB} dB limit, so group ${speaker.linkGroup} cannot go lower.`}
        </p>
      )}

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
