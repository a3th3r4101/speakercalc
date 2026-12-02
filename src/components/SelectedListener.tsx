import { Trash2 } from 'lucide-react'
import { MAX_HEIGHT_M, MIN_HEIGHT_M, isValidHeightM, type Listener, type RoomAction } from '../state/room'
import { NumberField } from './NumberField'
import { displayName } from './format'

interface Props {
  listener: Listener
  dispatch: (a: RoomAction) => void
}

export function heightError(n: number): string | null {
  return isValidHeightM(n) ? null : `Use ${MIN_HEIGHT_M} to ${MAX_HEIGHT_M} m`
}

export function SelectedListener({ listener, dispatch }: Props) {
  const { id } = listener
  return (
    <section className="panel" aria-label={`Selected: ${displayName(listener.name)}`}>
      <h2>Selected: {displayName(listener.name)}</h2>
      <div className="field">
        <label htmlFor="listener-name">Name</label>
        <input
          id="listener-name"
          type="text"
          value={listener.name}
          onChange={(e) => dispatch({ type: 'renameListener', id, name: e.target.value })}
        />
      </div>
      <NumberField
        label="Ear height (m)"
        value={listener.earHeightM}
        step={0.1}
        validate={heightError}
        onCommit={(earHeightM) => dispatch({ type: 'setEarHeight', id, earHeightM })}
      />
      <p className="hint">1.7 m standing, about 1.2 m seated.</p>
      <div className="field-row">
        <NumberField
          label="Across, x (m)"
          value={listener.xM}
          step={0.1}
          onCommit={(xM) => dispatch({ type: 'moveListener', id, xM, yM: listener.yM })}
        />
        <NumberField
          label="Along, y (m)"
          value={listener.yM}
          step={0.1}
          onCommit={(yM) => dispatch({ type: 'moveListener', id, xM: listener.xM, yM })}
        />
      </div>
      <button type="button" className="button danger" onClick={() => dispatch({ type: 'removeListener', id })}>
        <Trash2 size={16} aria-hidden="true" /> Remove listener
      </button>
    </section>
  )
}
