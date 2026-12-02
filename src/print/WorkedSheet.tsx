import { distanceWorking, reverbWorking, speedWorking, splWorking } from '../acoustics/working'
import { modelName } from '../speakers/library'
import {
  delayRows,
  isOverRated,
  linkGroups,
  listenerReport,
  speakerEffectivePowerW,
  reverbSummary,
  type DelayRow,
  type ListenerReport,
  type SpeakerRow,
} from '../state/report'
import { findModel, type Listener, type PlacedSpeaker, type RoomState } from '../state/room'
import { RoomView } from '../components/RoomView'
import { displayName, formatDb, formatM, formatMs, formatTrim as trimText, formatW } from '../components/format'

/**
 * The printable worked sheet: what the app worked out, and how, so someone
 * can check any answer with a calculator. Hidden on screen; shown by the
 * print stylesheet. Numbers come from src/acoustics and src/state; this file
 * only lays them out.
 */

interface Props {
  state: RoomState
}

const f2 = (n: number) => n.toFixed(2)
const f1 = (n: number) => n.toFixed(1)

function speakerPoint(s: PlacedSpeaker) {
  return { x: s.xM, y: s.yM, z: s.heightM }
}

function earPoint(l: Listener) {
  return { x: l.xM, y: l.yM, z: l.earHeightM }
}

/** "√(8.00² + 4.00² + 0.80²) = 8.94 m" */
function DistanceLine({ label, s, l }: { label: string; s: PlacedSpeaker; l: Listener }) {
  const w = distanceWorking(speakerPoint(s), earPoint(l))
  return (
    <div className="work-line">
      {label} = √({f2(Math.abs(w.dxM))}² + {f2(Math.abs(w.dyM))}² + {f2(Math.abs(w.dzM))}²) ={' '}
      <strong>{formatM(w.distanceM)}</strong>
    </div>
  )
}

/** "θ = 22.5° off aim; h = 90° ÷ 2 = 45°; −6 × (1 − cos(90° × 22.5 ÷ 45)) = −1.76 dB" */
function CoverageLine({ row, aimDeg, coverageDeg }: { row: SpeakerRow; aimDeg: number; coverageDeg: number }) {
  const theta = row.offAxisAngleDeg
  const h = Math.min(coverageDeg / 2, 180)
  const inside = theta <= h
  return (
    <div className="work-line">
      Off aim: aimed {f1(aimDeg)}°, ear is θ = {f1(theta)}° off; h = {coverageDeg}° ÷ 2 = {f1(h)}°;{' '}
      {inside
        ? `−6 × (1 − cos(90° × ${f1(theta)} ÷ ${f1(h)}))`
        : `−6 − 6 × (${f1(theta)} − ${f1(h)}) ÷ (180 − ${f1(h)})`}{' '}
      = <strong>{f2(row.offAxisDb)} dB</strong>
    </div>
  )
}

function ListenerWorking({ report, state }: { report: ListenerReport; state: RoomState }) {
  const { listener, rows, totalDb } = report
  const heard = rows.filter((r) => r.splDb !== null)
  return (
    <section className="sheet-block">
      <h3>
        {displayName(listener.name)}: {totalDb === null ? 'no sound' : formatDb(totalDb)}
      </h3>
      <p className="sheet-note">
        Ear at x {formatM(listener.xM)}, y {formatM(listener.yM)}, height {formatM(listener.earHeightM)}.
      </p>
      <ol className="sheet-steps">
        {rows.map((r) => {
          const speaker = state.speakers.find((s) => s.id === r.speakerId)!
          const trimmed = r.trimDb !== 0
          const header = `${displayName(r.name)} (${r.role}, ${r.model ? r.model.model : 'model missing'}, ${formatW(r.powerW)}${
            trimmed ? `, trim ${trimText(r.trimDb)}` : ''
          }${r.linkGroup ? `, link ${r.linkGroup}` : ''})`
          if (r.status !== 'ok' || !r.model || r.splDb === null) {
            return (
              <li key={r.speakerId}>
                <strong>{header}</strong>
                <div className="work-line">
                  {r.status === 'no-output' ? '0 W: no output, not counted.' : 'Model not in the library: not counted.'}
                </div>
              </li>
            )
          }
          const w = splWorking(r.model.sensitivityDb, r.powerW, r.distanceM)
          return (
            <li key={r.speakerId}>
              <strong>{header}</strong>
              <DistanceLine label="d" s={speaker} l={listener} />
              <CoverageLine row={r} aimDeg={speaker.aimDeg} coverageDeg={r.model.coverageHorizontalDeg} />
              <div className="work-line">
                Direct = {w.sensitivityDb} + 10·log({w.powerW}) − 20·log({f2(w.formulaDistanceM)}) + ({f2(r.offAxisDb)})
                {trimmed && ` + trim (${f1(r.trimDb)})`} ={' '}
                {w.sensitivityDb} + {f2(w.powerTermDb)} − {f2(w.distanceTermDb)} + ({f2(r.offAxisDb)})
                {trimmed && ` + (${f1(r.trimDb)})`} ={' '}
                <strong>{formatDb(r.directDb!)}</strong>
                {w.formulaDistanceM !== r.distanceM && ' (under 1 m counts as 1 m)'}
              </div>
              {r.reverbDb !== null && (
                <div className="work-line">
                  With its reverb: 10·log(10^({f1(r.directDb!)}/10) + 10^({f1(r.reverbDb)}/10)) ={' '}
                  <strong>{formatDb(r.splDb!)}</strong>
                </div>
              )}
              {r.arrivalMs !== null && (
                <div className="work-line">
                  Arrives at {formatMs(r.delayMs)} delay + {formatMs(r.arrivalMs - r.delayMs)} travel ={' '}
                  {formatMs(r.arrivalMs)}
                  {r.delayUnset && ' (its delay is not worked out, so it plays with none)'}
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {heard.length > 1 && totalDb !== null && (
        <div className="work-line">
          Total = 10·log({heard.map((r) => `10^(${f1(r.splDb!)}/10)`).join(' + ')}) ={' '}
          <strong>{formatDb(totalDb)}</strong>
        </div>
      )}
      {heard.length === 1 && totalDb !== null && (
        <div className="work-line">Only one speaker is heard, so the total is its level: {formatDb(totalDb)}.</div>
      )}
      {report.tooLoud && <p className="sheet-warning">Warning: above 85 dB.</p>}
      {report.echoRisk && (
        <p className="sheet-warning">
          Warning: echo risk. A sound within 10 dB of the loudest arrives more than 30 ms after the first.
        </p>
      )}
      {report.imageShift && (
        <p className="sheet-warning">
          Warning: a delay speaker is heard before the main speakers, so the sound seems to come from it.
        </p>
      )}
    </section>
  )
}

function DelayWorking({ row, state }: { row: DelayRow; state: RoomState }) {
  const speaker = state.speakers.find((s) => s.id === row.speakerId)!
  return (
    <section className="sheet-block">
      <h3>
        {displayName(row.name)}: {row.result ? formatMs(row.result.delayMs) : 'not worked out'}
      </h3>
      {!row.listener && <p className="sheet-note">No listener to work it out at.</p>}
      {row.listener && !row.main && <p className="sheet-note">No main speaker with output to align to.</p>}
      {row.result && row.listener && row.main && row.mainDistanceM !== null && row.delayDistanceM !== null && (
        <>
          <p className="sheet-note">
            Worked out at {displayName(row.listener.name)}
            {row.listenerIsAuto ? ' (the nearest listener)' : ''}, against {displayName(row.main.name)}, the main
            speaker nearest that listener.
          </p>
          <DistanceLine label="d main" s={row.main} l={row.listener} />
          <DistanceLine label="d delay" s={speaker} l={row.listener} />
          <div className="work-line">
            delay = ({f2(row.mainDistanceM)} − {f2(row.delayDistanceM)}) ÷ {f2(row.speedMps)} × 1000 +{' '}
            {state.offsetMs} = {f2(row.result.unclampedMs - state.offsetMs)} + {state.offsetMs} ={' '}
            <strong>{formatMs(row.result.unclampedMs)}</strong>
          </div>
          {row.result.clamped && (
            <p className="sheet-warning">
              The formula gives a negative delay, so it is set to 0 ms. The delay speaker is further from this
              listener than the main speaker is.
            </p>
          )}
        </>
      )}
    </section>
  )
}

export function WorkedSheet({ state }: Props) {
  const speed = speedWorking(state.temperatureC)
  const reverb = reverbSummary(state)
  const reports = state.listeners.flatMap((l) => {
    const r = listenerReport(state, l.id)
    return r ? [r] : []
  })
  const delays = delayRows(state)
  const delayById = new Map(delays.map((d) => [d.speakerId, d]))
  // Draw the plan with nothing selected, so no selection rings or paths print.
  const planState: RoomState = { ...state, selectedId: null, activeListenerId: null }

  return (
    <article className="worked-sheet">
      <header className="sheet-header">
        <h1>Speaker Planner: worked sheet</h1>
        <p>
          Printed {new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })}.
          Room {formatM(state.room.widthM)} wide × {formatM(state.room.lengthM)} long.
        </p>
      </header>

      <section className="sheet-block">
        <h2>Settings</h2>
        <div className="work-line">
          Air temperature {state.temperatureC} °C, so the speed of sound c = 331.3 + 0.606 × {state.temperatureC} ={' '}
          331.3 + {f2(speed.temperatureTermMps)} = <strong>{f2(speed.speedMps)} m/s</strong>
        </div>
        <div className="work-line">Precedence offset added to every delay: {formatMs(state.offsetMs)}</div>
        {state.reverbOn ? (
          <>
            <div className="work-line">
              Room reverb (Sabine), ceiling {formatM(state.ceilingM)}, average absorption a = {state.absorption}:
            </div>
            <div className="work-line">
              V = {f2(state.room.widthM)} × {f2(state.room.lengthM)} × {f2(state.ceilingM)} ={' '}
              {f1(reverb.volumeM3)} m³; S = 2 × ({f2(state.room.widthM)}×{f2(state.room.lengthM)} +{' '}
              {f2(state.room.widthM)}×{f2(state.ceilingM)} + {f2(state.room.lengthM)}×{f2(state.ceilingM)}) ={' '}
              {f1(reverb.surfaceM2)} m²
            </div>
            <div className="work-line">
              RT60 = 0.161 × {f1(reverb.volumeM3)} ÷ ({f1(reverb.surfaceM2)} × {state.absorption}) ={' '}
              <strong>{f2(reverb.rt60S)} s</strong>; R = {f1(reverb.surfaceM2)} × {state.absorption} ÷ (1 −{' '}
              {state.absorption}) = <strong>{f1(reverb.roomConstantM2)} m²</strong>
            </div>
          </>
        ) : (
          <div className="work-line">Room reverb: switched off (direct sound only).</div>
        )}
        <div className="work-line">Speaker data: {state.librarySource}</div>
      </section>

      <section className="sheet-block sheet-plan">
        <h2>Plan</h2>
        <RoomView state={planState} dispatch={() => {}} />
        <p className="sheet-note">
          Main speaker: filled square. Delay speaker: diamond. Listener: circle. (0, 0) is the bottom-left corner;
          x runs across, y runs along.
        </p>
      </section>

      <section className="sheet-block">
        <h2>Speakers</h2>
        {state.speakers.length === 0 ? (
          <p className="sheet-note">No speakers placed.</p>
        ) : (
          <table className="sheet-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Model</th>
                <th className="num">Sensitivity</th>
                <th className="num">Power (rated)</th>
                <th className="num">Trim</th>
                <th>Link</th>
                <th className="num">x, y, height</th>
                <th className="num">Aim</th>
                <th className="num">Delay</th>
              </tr>
            </thead>
            <tbody>
              {state.speakers.map((s) => {
                const m = findModel(state, s.modelId)
                const d = delayById.get(s.id)
                return (
                  <tr key={s.id}>
                    <td>{displayName(s.name)}</td>
                    <td>{s.role}</td>
                    <td>{m ? modelName(m) : `missing (${s.modelId})`}</td>
                    <td className="num">{m ? `${m.sensitivityDb} dB` : '–'}</td>
                    <td className="num">
                      {formatW(s.powerW)}
                      {m ? ` (${formatW(m.powerContinuousW)})` : ''}
                      {isOverRated(s, m) ? ' over rating' : ''}
                    </td>
                    <td className="num">
                      {trimText(s.trimDb)}
                      {s.trimDb !== 0 && s.powerW > 0 ? ` (= ${formatW(speakerEffectivePowerW(s))})` : ''}
                    </td>
                    <td>{s.linkGroup ?? '–'}</td>
                    <td className="num">
                      {f2(s.xM)}, {f2(s.yM)}, {f2(s.heightM)} m
                    </td>
                    <td className="num">
                      {f1(s.aimDeg)}°{m ? ` (${m.coverageHorizontalDeg}° wide)` : ''}
                    </td>
                    <td className="num">
                      {s.role === 'main' ? '0.0 ms' : d?.result ? formatMs(d.result.delayMs) : 'not set'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        {linkGroups(state).map((g) => (
          <p key={g.group} className="sheet-note">
            Link group {g.group}: {g.members.map((s) => `${displayName(s.name)} (${s.role}, ${trimText(s.trimDb)})`).join(', ')}.
            Their trims move together.
          </p>
        ))}
      </section>

      {state.reverbOn && state.speakers.length > 0 && (
        <section className="sheet-block">
          <h2>Reverberant level of each speaker</h2>
          <p className="sheet-note">
            Q = 180 ÷ asin(sin(H/2) × sin(V/2)), with coverage above 180° counted as 180°. Lw = sensitivity +
            10·log(P) + 11 − 10·log(Q). Lrev = Lw + 10·log(4 ÷ R). The same everywhere in the room.
          </p>
          <ol className="sheet-steps">
            {state.speakers.map((s) => {
              const m = findModel(state, s.modelId)
              if (!m || s.powerW <= 0) {
                return (
                  <li key={s.id}>
                    <strong>{displayName(s.name)}</strong>: {m ? 'no output' : 'model missing'}, no reverb.
                  </li>
                )
              }
              const w = reverbWorking(
                m.sensitivityDb,
                s.powerW,
                m.coverageHorizontalDeg,
                m.coverageVerticalDeg,
                reverb.roomConstantM2,
                s.trimDb,
              )
              return (
                <li key={s.id}>
                  <strong>{displayName(s.name)}</strong> ({m.model}, {formatW(s.powerW)}, {m.coverageHorizontalDeg}° ×{' '}
                  {m.coverageVerticalDeg}°)
                  <div className="work-line">
                    Q = 180 ÷ asin(sin({f1(w.horizontalDeg / 2)}°) × sin({f1(w.verticalDeg / 2)}°)) = 180 ÷ asin(
                    {w.sineProduct.toFixed(4)}) = 180 ÷ {f2(w.asinDeg)} = {f2(w.q)}
                  </div>
                  <div className="work-line">
                    Lw = {m.sensitivityDb} + {f2(w.powerTermDb)} + 11 − {f2(w.qTermDb)} = {f2(w.powerLevelDb)} dB; Lrev ={' '}
                    {f2(w.powerLevelDb)} + ({f2(w.roomTermDb)}){w.trimDb !== 0 && ` + trim (${f1(w.trimDb)})`} ={' '}
                    <strong>{formatDb(w.reverbDb)}</strong>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      )}

      <section className="sheet-block">
        <h2>Listeners</h2>
        {state.listeners.length === 0 ? (
          <p className="sheet-note">No listeners placed.</p>
        ) : (
          <table className="sheet-table">
            <thead>
              <tr>
                <th>Name</th>
                <th className="num">x, y, ear height</th>
                <th className="num">Combined level</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.listener.id}>
                  <td>{displayName(r.listener.name)}</td>
                  <td className="num">
                    {f2(r.listener.xM)}, {f2(r.listener.yM)}, {f2(r.listener.earHeightM)} m
                  </td>
                  <td className="num">{r.totalDb === null ? 'no sound' : formatDb(r.totalDb)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {reports.length > 0 && (
        <section>
          <h2>Level at each listener</h2>
          <p className="sheet-note">
            d is the straight-line 3D distance from speaker to ear. Direct = sensitivity + 10·log(power) −
            20·log(d) + off-aim loss. The off-aim loss is 0 dB on the aim, −6 dB at the edge of coverage and −12
            dB behind. Levels add as powers: total = 10·log(Σ 10^(L/10)).
            {state.reverbOn ? ' Each speaker’s direct level is combined with its reverberant level first.' : ''}
          </p>
          {reports.map((r) => (
            <ListenerWorking key={r.listener.id} report={r} state={state} />
          ))}
        </section>
      )}

      {delays.length > 0 && (
        <section>
          <h2>Delay times</h2>
          <p className="sheet-note">
            delay = (d main − d delay) ÷ c × 1000 + offset, never below 0 ms. The delay speaker&apos;s sound then
            arrives just after the main speaker&apos;s, so the sound seems to come from the stage.
          </p>
          {delays.map((d) => (
            <DelayWorking key={d.speakerId} row={d} state={state} />
          ))}
        </section>
      )}

      <section className="sheet-block">
        <h2>Assumptions</h2>
        <ul className="sheet-assumptions">
          <li>
            {state.reverbOn
              ? 'Reverb is statistical (Sabine): one reverberant level for the whole room, from its volume, surface and average absorption. Individual reflections and echoes off walls are not modelled.'
              : 'Room reverb is switched off: direct sound only, in free field. Real levels at the back of a room are usually a little higher.'}
          </li>
          <li>
            Each speaker is a point source. Its horizontal coverage angle and aim set the off-aim loss; vertical
            coverage and tilt are not modelled.
          </li>
          <li>
            Levels are broadband (no frequency detail) and add as powers. Interference between speakers is
            ignored.
          </li>
          <li>Distances are 3D straight lines. A distance under 1 m counts as 1 m.</li>
          <li>
            The speed of sound depends on air temperature only. Wind, humidity, air absorption and the audience are
            ignored.
          </li>
          <li>The room is a rectangle.</li>
          <li>
            Levels come from the speaker&apos;s sensitivity (1 W / 1 m) and the power set here; they do not limit at
            the speaker&apos;s maximum SPL.
          </li>
          <li>
            A speaker&apos;s trim is added to its direct and reverberant level. A trim of t dB is the same as
            driving it with power × 10^(t ÷ 10), and that trimmed power is what is checked against the rating.
            Linked speakers (groups A to F) have their trims moved by the same number of dB.
          </li>
          <li>
            Warnings: above 85 dB; echo risk when a sound within 10 dB of the loudest arrives more than 30 ms after
            the first.
          </li>
          <li>
            Shown to 1 decimal place for dB and ms and 2 for metres. The app keeps full precision, so redoing a
            step from the rounded numbers may differ in the last digit.
          </li>
        </ul>
      </section>
    </article>
  )
}
