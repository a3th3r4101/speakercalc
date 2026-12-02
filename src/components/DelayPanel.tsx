import { Timer, TriangleAlert } from 'lucide-react'
import { delayRows, type DelayRow } from '../state/report'
import type { RoomState } from '../state/room'
import { displayName, formatMs } from './format'

interface Props {
  state: RoomState
}

function DelayItem({ row, state }: { row: DelayRow; state: RoomState }) {
  const { result } = row
  return (
    <li className="delay-item">
      <div className="delay-head">
        <strong>{displayName(row.name)}</strong>
        <span className="delay-value">{result ? formatMs(result.delayMs) : '–'}</span>
      </div>
      {!row.listener && <p className="hint">Add a listener to work out this delay.</p>}
      {row.listener && !row.main && (
        <p className="hint">Needs at least one main speaker with a model and power above 0 W.</p>
      )}
      {result && row.main && row.mainDistanceM !== null && row.delayDistanceM !== null && (
        <>
          <p className="hint">
            Worked out at {displayName(row.listener!.name)}
            {row.listenerIsAuto ? ' (nearest listener)' : ''}, against {displayName(row.main.name)}.
          </p>
          <p className="row-working">
            ({row.mainDistanceM.toFixed(2)} m − {row.delayDistanceM.toFixed(2)} m) ÷ {row.speedMps.toFixed(2)} m/s ×
            1000 + {state.offsetMs} ms = {formatMs(result.unclampedMs)}
          </p>
          {result.clamped && (
            <p className="warning" role="alert">
              <TriangleAlert size={16} aria-hidden="true" /> The formula gives a negative delay, so it is
              set to 0 ms. This speaker is further from {displayName(row.listener!.name)} than the main
              is: move it, or pick a listener it covers.
            </p>
          )}
        </>
      )}
    </li>
  )
}

export function DelayPanel({ state }: Props) {
  const rows = delayRows(state)
  const c = rows[0]?.speedMps
  return (
    <section className="panel" aria-labelledby="delay-heading">
      <h2 id="delay-heading">
        <Timer size={18} aria-hidden="true" /> Delay times
      </h2>
      {rows.length === 0 ? (
        <p className="hint">
          Select a speaker and set its role to Delay to work out its delay time.
        </p>
      ) : (
        <>
          <ul className="delay-list">
            {rows.map((r) => (
              <DelayItem key={r.speakerId} row={r} state={state} />
            ))}
          </ul>
          <p className="hint">
            Speed of sound at {state.temperatureC} °C: 331.3 + 0.606 × {state.temperatureC} ={' '}
            {c?.toFixed(2)} m/s. Precedence offset {formatMs(state.offsetMs)}. Distances are 3D.
          </p>
        </>
      )}
    </section>
  )
}
