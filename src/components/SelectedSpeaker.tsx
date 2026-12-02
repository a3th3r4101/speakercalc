import { Trash2 } from 'lucide-react'
import type { PlacedSpeaker, RoomAction } from '../state/room'
import { NumberField } from './NumberField'
import { displayName } from './format'

interface Props {
  speaker: PlacedSpeaker | undefined
  dispatch: (a: RoomAction) => void
}

export function SelectedSpeaker({ speaker, dispatch }: Props) {
  if (!speaker) {
    return (
      <section className="panel">
        <h2>Selected speaker</h2>
        <p className="hint">
          Select a speaker in the room to rename it, set its exact position or remove it.
        </p>
      </section>
    )
  }
  const { id } = speaker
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
