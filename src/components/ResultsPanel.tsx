import { TriangleAlert, User } from 'lucide-react'
import { HEARING_WARNING_DB } from '../acoustics/levels'
import { listenerReport, type SpeakerRow } from '../state/report'
import type { RoomState } from '../state/room'
import { displayName, formatDb, formatM, formatMs, formatTrim, formatW } from './format'

interface Props {
  state: RoomState
}

/** The working for one speaker's level, as numbers in the formula. */
function working(r: SpeakerRow): string {
  if (r.status === 'model-missing') return 'Model not in library: not counted'
  if (r.status === 'no-output' || r.splDb === null) return '0 W: no output, not counted'
  const clamp = r.formulaDistanceM !== r.distanceM ? ' (under 1 m counts as 1 m)' : ''
  const offAxis =
    Math.abs(r.offAxisDb) < 0.005
      ? ''
      : ` − ${Math.abs(r.offAxisDb).toFixed(2)} (${r.offAxisAngleDeg.toFixed(1)}° off aim)`
  const trim = r.trimDb === 0 ? '' : ` ${r.trimDb > 0 ? '+' : '−'} ${Math.abs(r.trimDb).toFixed(1)} (trim)`
  return `Direct: ${r.model!.sensitivityDb} + 10·log(${r.powerW}) − 20·log(${r.formulaDistanceM.toFixed(2)})${offAxis}${trim} = ${formatDb(r.directDb!)}${clamp}`
}

export function ResultsPanel({ state }: Props) {
  const report = state.activeListenerId ? listenerReport(state, state.activeListenerId) : null

  if (!report) {
    return (
      <section className="panel results">
        <h2>
          <User size={18} aria-hidden="true" /> Levels
        </h2>
        <p className="hint">
          {state.listeners.length === 0
            ? 'Press “Add listener” to see how loud it is at a spot in the room.'
            : 'Select a listener in the room to see the level from each speaker.'}
        </p>
      </section>
    )
  }

  const { listener, rows, totalDb, tooLoud } = report
  const heard = rows.filter((r) => r.splDb !== null)

  return (
    <section className="panel results">
      <div>
        <h2>
          <User size={18} aria-hidden="true" /> {displayName(listener.name)}
        </h2>
        <p className="hint">
          {formatM(listener.xM)} across, {formatM(listener.yM)} along, ears at {formatM(listener.earHeightM)}
        </p>
      </div>

      <div>
        <p className="hint">Combined level</p>
        <p className={`total${tooLoud ? ' is-loud' : ''}`}>{totalDb === null ? 'No sound' : formatDb(totalDb)}</p>
        {tooLoud && (
          <p className="warning" role="alert">
            <TriangleAlert size={16} aria-hidden="true" /> Above {HEARING_WARNING_DB} dB, the workplace limit
            for an 8-hour day. Every 3 dB more halves the safe time.
          </p>
        )}
        {totalDb === null && <p className="hint">No speaker with output can be heard here.</p>}
        {report.directTotalDb !== null && report.reverbTotalDb !== null && (
          <p className="hint">
            Direct sound {formatDb(report.directTotalDb)} + room reverb {formatDb(report.reverbTotalDb)}
          </p>
        )}
        {report.echoRisk && (
          <p className="warning" role="alert">
            <TriangleAlert size={16} aria-hidden="true" /> Echo risk: a speaker within 10 dB of the loudest
            arrives more than 30 ms after the first sound. Check the delay times and offset.
          </p>
        )}
        {report.imageShift && (
          <p className="warning" role="alert">
            <TriangleAlert size={16} aria-hidden="true" /> A delay speaker is heard before the main speakers,
            so the sound will seem to come from it instead of the stage.
          </p>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="hint">No speakers in the room yet.</p>
      ) : (
        <table className="levels">
          <thead>
            <tr>
              <th scope="col">Speaker</th>
              <th scope="col" className="num">Distance</th>
              <th scope="col" className="num">Level</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.speakerId} className={r.splDb === null ? 'is-silent' : undefined}>
                <td>
                  <strong>{displayName(r.name)}</strong>
                  <span className="row-detail">
                    {r.model ? `${r.model.model}, ${formatW(r.powerW)}` : 'model missing'}
                    {r.trimDb !== 0 && `, trim ${formatTrim(r.trimDb)}`}
                    {r.linkGroup && `, link ${r.linkGroup}`}
                  </span>
                  <span className="row-working">{working(r)}</span>
                  {r.reverbDb !== null && r.directDb !== null && (
                    <span className="row-working">
                      Reverb: {formatDb(r.reverbDb)}, so this speaker gives {formatDb(r.splDb!)}
                    </span>
                  )}
                  {r.arrivalMs !== null && (
                    <span className="row-working">
                      {r.role === 'delay' ? 'Delay' : 'Main'}: arrives at {formatMs(r.arrivalMs)} ({formatMs(r.delayMs)} delay
                      + {formatMs(r.arrivalMs - r.delayMs)} travel)
                      {r.delayUnset ? '. Its delay is not worked out yet, so it plays with none.' : ''}
                    </span>
                  )}
                </td>
                <td className="num">{formatM(r.distanceM)}</td>
                <td className="num">{r.splDb === null ? '–' : formatDb(r.splDb)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {heard.length > 1 && totalDb !== null && (
        <p className="row-working">
          Total = 10·log({heard.map((r) => `10^(${r.splDb!.toFixed(1)}/10)`).join(' + ')}) = {formatDb(totalDb)}
        </p>
      )}

      <p className="hint">
        3D distances, horizontal coverage angles{state.reverbOn ? ' and Sabine room reverb' : '; room reverb is switched off'}.
        Arrival times use the direct sound at {state.temperatureC} °C.
      </p>
    </section>
  )
}
