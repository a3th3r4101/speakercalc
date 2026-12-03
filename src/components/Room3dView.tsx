import { useId, useMemo, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { SPEAKER_SIZE, listenerBody, speakerBoxFaces } from '../acoustics/bodies'
import { ringRuns, segmentPoints } from '../acoustics/wavefront'
import {
  arcPoints3d,
  boxCorners,
  depthOfDirection,
  directionFromBearing,
  fitView3d,
  gridStepM,
  levelCircleRadiiPx,
  roomToSvg3d,
  type Point,
  type Point3,
} from '../acoustics/geometry'
import { firstArrivalMs, listenerReport, soundFrontReferenceDb, soundFronts, soundPlaneHeightM } from '../state/report'
import { findModel, type RoomAction, type RoomState } from '../state/room'
import { dragTurn, keyTurn, type ViewAction, type ViewState } from '../state/view'
import { displayName, formatM } from './format'

/** Same drawing box as the plan. */
const BOX_W = 800
const BOX_H = 560
const PAD = 56
const SPEAKER_PX = 16
/** The square or diamond marked on each box, so main and delay differ in black and white too. */
const MARK_PX = 8
const LISTENER_R = 8

/** The four walls: corner numbers from boxCorners (0–3 floor, 4–7 ceiling) and the way each faces out. */
const WALLS: { corners: [number, number, number, number]; outward: Point3 }[] = [
  { corners: [0, 1, 5, 4], outward: { x: 0, y: -1, z: 0 } },
  { corners: [1, 2, 6, 5], outward: { x: 1, y: 0, z: 0 } },
  { corners: [2, 3, 7, 6], outward: { x: 0, y: 1, z: 0 } },
  { corners: [3, 0, 4, 7], outward: { x: -1, y: 0, z: 0 } },
]
/** The two walls that meet at each vertical edge (edge n runs from corner n up to corner n + 4). */
const EDGE_WALLS: [number, number][] = [
  [3, 0],
  [0, 1],
  [1, 2],
  [2, 3],
]

const pts = (ps: readonly Point[]) => ps.map((p) => `${p.x},${p.y}`).join(' ')

interface Props {
  state: RoomState
  dispatch: (a: RoomAction) => void
  view: ViewState
  viewDispatch: (a: ViewAction) => void
  /** Sound travel time to draw the sound fronts at, ms; null or 0 draws none. */
  soundTimeMs?: number | null
}

/**
 * The room as a box seen from an angle: speakers on poles at their real
 * height, listeners at ear height and the 3D sound paths. Positions are
 * changed in the plan or the fields; here you turn the view and select.
 */
export function Room3dView({ state, dispatch, view, viewDispatch, soundTimeMs = null }: Props) {
  const { room, speakers, listeners, selectedId } = state
  const box = { widthM: room.widthM, lengthM: room.lengthM, heightM: state.ceilingM }
  const v = fitView3d(box, view.yawDeg, view.pitchDeg, BOX_W, BOX_H, PAD)
  const P = (p: Point3) => roomToSvg3d(p, v)
  const corners = boxCorners(box).map(P)
  const back = WALLS.map((w) => depthOfDirection(w.outward, v) > 1e-9)
  const step = gridStepM(room)
  const sizeM = Math.max(room.widthM, room.lengthM)
  const aimM = sizeM * 0.06
  const wedgeM = sizeM * 0.15
  const report = state.activeListenerId ? listenerReport(state, state.activeListenerId) : null
  const drag = useRef<{ x: number; y: number } | null>(null)
  const clipId = `room3d-clip-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const showSound = soundTimeMs !== null && soundTimeMs > 0
  const plane = soundPlaneHeightM(state)
  const fronts = showSound ? soundFronts(state, soundTimeMs, plane) : []
  const frontRef = showSound ? soundFrontReferenceDb(state) : null
  const firstArrivals = useMemo(
    () => new Map(state.listeners.map((l) => [l.id, firstArrivalMs(state, l.id)])),
    [state],
  )

  function startTurn(e: PointerEvent<SVGSVGElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY }
  }
  function moveTurn(e: PointerEvent<SVGSVGElement>) {
    if (!drag.current) return
    const dx = e.clientX - drag.current.x
    const dy = e.clientY - drag.current.y
    drag.current = { x: e.clientX, y: e.clientY }
    viewDispatch({ type: 'turn', ...dragTurn(dx, dy) })
  }
  function endTurn() {
    drag.current = null
  }
  function handleKey(e: KeyboardEvent<SVGSVGElement>) {
    const t = keyTurn(e.key, e.shiftKey)
    if (!t) return
    e.preventDefault()
    viewDispatch({ type: 'turn', ...t })
  }
  function selectOnPress(e: PointerEvent, id: string) {
    e.stopPropagation()
    dispatch({ type: 'select', id })
  }

  // Floor grid lines.
  const gridLines: { key: string; a: Point; b: Point }[] = []
  for (let x = step; x < room.widthM - 1e-9; x += step) {
    gridLines.push({ key: `x${x}`, a: P({ x, y: 0, z: 0 }), b: P({ x, y: room.lengthM, z: 0 }) })
  }
  for (let y = step; y < room.lengthM - 1e-9; y += step) {
    gridLines.push({ key: `y${y}`, a: P({ x: 0, y, z: 0 }), b: P({ x: room.widthM, y, z: 0 }) })
  }

  // Speakers and listeners, drawn furthest first so nearer ones sit on top.
  const items: { key: string; depthM: number; node: ReactNode }[] = []

  for (const s of speakers) {
    const model = findModel(state, s.modelId)
    const selected = s.id === selectedId
    const at = { x: s.xM, y: s.yM, z: s.heightM }
    const top = P(at)
    const foot = P({ ...at, z: 0 })
    const boxBottom = P({ ...at, z: Math.max(0, at.z - SPEAKER_SIZE.heightM / 2) })
    const faces = speakerBoxFaces(at, s.aimDeg).filter((f) => depthOfDirection(f.outward, v) < -1e-9)
    const aimDir = directionFromBearing(s.aimDeg)
    const aimEnd = P({ x: at.x + aimDir.x * aimM, y: at.y + aimDir.y * aimM, z: at.z })
    const diamond = s.role === 'delay' ? `rotate(45 ${top.x} ${top.y})` : undefined
    const boxPx = faces.flatMap((f) => f.corners.map(P))
    const boxTopPx = boxPx.length > 0 ? Math.min(...boxPx.map((p) => p.y)) : top.y - SPEAKER_PX / 2
    items.push({
      key: s.id,
      depthM: top.depthM,
      node: (
        <g
          key={s.id}
          className={`speaker${s.role === 'delay' ? ' is-delay' : ''}${selected ? ' is-selected' : ''}`}
          tabIndex={0}
          role="button"
          aria-pressed={selected}
          aria-label={`${displayName(s.name)}, ${s.role} speaker, ${formatM(s.heightM)} high, at ${formatM(s.xM)} across, ${formatM(s.yM)} along.`}
          onPointerDown={(e) => selectOnPress(e, s.id)}
          onFocus={() => dispatch({ type: 'select', id: s.id })}
        >
          {selected && model && (
            <polygon
              className="coverage-wedge"
              points={pts([top, ...arcPoints3d(at, s.aimDeg, model.coverageHorizontalDeg, wedgeM).map(P)])}
              aria-hidden="true"
            />
          )}
          <line className="pole" x1={foot.x} y1={foot.y} x2={boxBottom.x} y2={boxBottom.y} aria-hidden="true" />
          <circle className="pole-foot" cx={foot.x} cy={foot.y} r={3} aria-hidden="true" />
          <line className="aim-line" x1={top.x} y1={top.y} x2={aimEnd.x} y2={aimEnd.y} aria-hidden="true" />
          <circle className="speaker-hit" cx={top.x} cy={top.y} r={SPEAKER_PX} />
          {/* The speaker box, true size: the faces you can see, the front (grille) darkest. */}
          {faces.map((f, i) => (
            <polygon
              key={i}
              className={`box-face${f.front ? ' is-front' : f.outward.z > 0 ? ' is-top' : ''}`}
              points={pts(f.corners.map(P))}
              aria-hidden="true"
            />
          ))}
          {selected && (
            <rect
              className="speaker-ring"
              x={top.x - SPEAKER_PX / 2 - 5}
              y={top.y - SPEAKER_PX / 2 - 5}
              width={SPEAKER_PX + 10}
              height={SPEAKER_PX + 10}
              rx={3}
              transform={diamond}
            />
          )}
          <rect
            className="speaker-mark"
            x={top.x - MARK_PX / 2}
            y={top.y - MARK_PX / 2}
            width={MARK_PX}
            height={MARK_PX}
            transform={diamond}
            aria-hidden="true"
          />
          <text className="speaker-label" x={top.x} y={Math.min(boxTopPx, top.y - SPEAKER_PX / 2) - 20} textAnchor="middle">
            {displayName(s.name)}
          </text>
          <text
            className={`speaker-detail${model ? '' : ' is-warning'}`}
            x={top.x}
            y={Math.min(boxTopPx, top.y - SPEAKER_PX / 2) - 7}
            textAnchor="middle"
          >
            {formatM(s.heightM)} high{model ? '' : ', model missing'}
          </text>
        </g>
      ),
    })
  }

  for (const l of listeners) {
    const selected = l.id === selectedId
    const ear = P({ x: l.xM, y: l.yM, z: l.earHeightM })
    const foot = P({ x: l.xM, y: l.yM, z: 0 })
    const body = listenerBody({ x: l.xM, y: l.yM, z: l.earHeightM })
    const shoulder = P({ x: l.xM, y: l.yM, z: body.shoulderM })
    const { rx, ry } = levelCircleRadiiPx(body.radiusM, v)
    const first = showSound ? (firstArrivals.get(l.id) ?? null) : null
    const reached = first !== null && soundTimeMs !== null && soundTimeMs >= first
    items.push({
      key: l.id,
      depthM: ear.depthM,
      node: (
        <g
          key={l.id}
          className={`listener${selected ? ' is-selected' : ''}${reached ? ' is-reached' : ''}`}
          tabIndex={0}
          role="button"
          aria-pressed={selected}
          aria-label={`${displayName(l.name)}, listener with ears ${formatM(l.earHeightM)} high, at ${formatM(l.xM)} across, ${formatM(l.yM)} along.`}
          onPointerDown={(e) => selectOnPress(e, l.id)}
          onFocus={() => dispatch({ type: 'select', id: l.id })}
        >
          {/* The body, true size: a column as wide as the shoulders, up to the shoulders. */}
          <path
            className="body-3d"
            d={`M ${foot.x - rx} ${foot.y} L ${shoulder.x - rx} ${shoulder.y} A ${rx} ${ry} 0 0 1 ${shoulder.x + rx} ${shoulder.y} L ${foot.x + rx} ${foot.y} A ${rx} ${ry} 0 0 1 ${foot.x - rx} ${foot.y} Z`}
            aria-hidden="true"
          />
          <ellipse className="body-3d-top" cx={shoulder.x} cy={shoulder.y} rx={rx} ry={ry} aria-hidden="true" />
          <line className="pole is-listener" x1={shoulder.x} y1={shoulder.y} x2={ear.x} y2={ear.y} aria-hidden="true" />
          <circle className="speaker-hit" cx={ear.x} cy={ear.y} r={LISTENER_R + 8} />
          {selected && <circle className="listener-ring" cx={ear.x} cy={ear.y} r={LISTENER_R + 6} />}
          <circle className="listener-dot" cx={ear.x} cy={ear.y} r={LISTENER_R} />
          <text className="speaker-label" x={ear.x} y={ear.y - LISTENER_R - 18} textAnchor="middle">
            {displayName(l.name)}
          </text>
          <text className="speaker-detail" x={ear.x} y={ear.y - LISTENER_R - 6} textAnchor="middle">
            ears {formatM(l.earHeightM)}
          </text>
        </g>
      ),
    })
  }
  items.sort((a, b) => b.depthM - a.depthM)

  const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  const widthAt = mid(corners[0], corners[1])
  const lengthAt = mid(corners[0], corners[3])
  const heightAt = mid(corners[0], corners[4])

  return (
    <svg
      className="room room-3d"
      viewBox={`0 0 ${BOX_W} ${BOX_H}`}
      role="group"
      aria-label={`3D view of the room, ${formatM(room.widthM)} by ${formatM(room.lengthM)}, ceiling ${formatM(state.ceilingM)}. Drag or use the arrow keys to turn it.`}
      tabIndex={0}
      onPointerDown={startTurn}
      onPointerMove={moveTurn}
      onPointerUp={endTurn}
      onPointerCancel={endTurn}
      onKeyDown={handleKey}
    >
      {/* Walls on the far side, seen from inside the room */}
      {WALLS.map((w, i) =>
        back[i] ? <polygon key={`wall${i}`} className="wall-back" points={pts(w.corners.map((c) => corners[c]))} /> : null,
      )}

      {/* Floor and its grid */}
      <polygon className="room-floor" points={pts(corners.slice(0, 4))} />
      {gridLines.map((g) => (
        <line key={g.key} className="room-grid" x1={g.a.x} y1={g.a.y} x2={g.b.x} y2={g.b.y} />
      ))}
      <polygon className="room-walls floor-edge" points={pts(corners.slice(0, 4))} />

      {/* Near vertical edges and the ceiling outline, dashed so you can see in */}
      {EDGE_WALLS.map(([a, b], n) =>
        back[a] || back[b] ? null : (
          <line
            key={`edge${n}`}
            className="near-edge"
            x1={corners[n].x}
            y1={corners[n].y}
            x2={corners[n + 4].x}
            y2={corners[n + 4].y}
          />
        ),
      )}
      <polygon className="ceiling-edge" points={pts(corners.slice(4, 8))} />

      {/* Sizes along the edges from the (0, 0) corner */}
      <text className="room-size" x={widthAt.x} y={widthAt.y + 18} textAnchor="middle">
        x {formatM(room.widthM)}
      </text>
      <text className="room-size" x={lengthAt.x} y={lengthAt.y + 18} textAnchor="middle">
        y {formatM(room.lengthM)}
      </text>
      <text className="room-size" x={heightAt.x - 10} y={heightAt.y} textAnchor="end">
        ceiling {formatM(state.ceilingM)}
      </text>
      <text className="room-tick" x={corners[0].x} y={corners[0].y + 34} textAnchor="middle">
        (0, 0)
      </text>

      {speakers.length === 0 && (
        <text className="room-empty" x={BOX_W / 2} y={BOX_H / 2} textAnchor="middle">
          No speakers yet. Press “Add speaker”.
        </text>
      )}

      {/* 3D sound paths from the selected listener to each speaker, labelled with the distance used in the sums */}
      {report &&
        report.rows.map((r) => {
          const sp = speakers.find((s) => s.id === r.speakerId)
          if (!sp) return null
          const a = P({ x: sp.xM, y: sp.yM, z: sp.heightM })
          const b = P({ x: report.listener.xM, y: report.listener.yM, z: report.listener.earHeightM })
          const m = mid(a, b)
          return (
            <g key={`path-${r.speakerId}`} aria-hidden="true">
              <line className={`sound-path${r.status === 'ok' ? '' : ' is-silent'}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
              <text className="path-label" x={m.x} y={m.y - 6} textAnchor="middle">
                {formatM(r.distanceM)}
              </text>
            </g>
          )
        })}

      {/* Sound fronts where they pass ear height, stopped at the walls (no reflections) */}
      {showSound && frontRef !== null && (
        <g aria-hidden="true">
          <clipPath id={clipId}>
            <polygon points={pts(boxCorners(box).slice(0, 4).map((c) => P({ ...c, z: plane })))} />
          </clipPath>
          <g clipPath={`url(#${clipId})`}>
            {fronts.flatMap((f) =>
              ringRuns(f.segments, frontRef).map((run) => (
                <polyline
                  key={`${f.speakerId}-${run.fromDeg}`}
                  className={`front${f.role === 'delay' ? ' is-delay' : ''}`}
                  points={pts(segmentPoints(f.centre, f.ringRadiusM!, plane, run).map(P))}
                  style={{ opacity: run.opacity }}
                />
              )),
            )}
          </g>
        </g>
      )}

      {items.map((item) => item.node)}
    </svg>
  )
}
