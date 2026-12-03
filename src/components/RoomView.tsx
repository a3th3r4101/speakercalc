import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { listenerBody, speakerFootprint } from '../acoustics/bodies'
import { BAND_COUNT, bandEdges, bandIndex } from '../acoustics/heatmap'
import { ringRuns, segmentPoints } from '../acoustics/wavefront'
import { directionFromBearing, fitScale, gridStepM, roomToSvg, svgToRoom, type Point } from '../acoustics/geometry'
import {
  appliedDelaysMs,
  firstArrivalMs,
  isOverRated,
  levelAt,
  listenerReport,
  loudnessMap,
  soundFrontReferenceDb,
  soundFronts,
  soundPlaneHeightM,
  unsetDelayIds,
} from '../state/report'
import { findModel, type RoomAction, type RoomState } from '../state/room'
import { displayName, formatDb, formatM, formatMs, formatTrim, formatW } from './format'

/** The drawing is laid out in this box; CSS then scales it to fit the screen. */
const BOX_W = 800
const BOX_H = 560
const PAD = 48
const SPEAKER_PX = 18
const LISTENER_R = 9
const AIM_PX = 26
const WEDGE_PX = 90

/** An SVG path for a sector from p, centred on the aim, as wide as the coverage. */
function wedgePath(p: Point, aimDeg: number, coverageDeg: number): string {
  const half = Math.min(coverageDeg, 359.9) / 2
  const steps = 24
  const points: string[] = []
  for (let i = 0; i <= steps; i++) {
    const d = directionFromBearing(aimDeg - half + (2 * half * i) / steps)
    // SVG y points down, so a room +y step is a negative SVG y step.
    points.push(`${p.x + d.x * WEDGE_PX} ${p.y - d.y * WEDGE_PX}`)
  }
  return `M ${p.x} ${p.y} L ${points.join(' L ')} Z`
}

type Kind = 'speaker' | 'listener'

function moveAction(kind: Kind, id: string, xM: number, yM: number): RoomAction {
  return kind === 'speaker' ? { type: 'moveSpeaker', id, xM, yM } : { type: 'moveListener', id, xM, yM }
}

interface Props {
  state: RoomState
  dispatch: (a: RoomAction) => void
  /** Shade the room by predicted level (the loudness map). */
  showMap?: boolean
  /** Sound travel time to draw the sound fronts at, ms; null or 0 draws none. */
  soundTimeMs?: number | null
}

/** "< 87", "87–90", ..., "≥ 102" */
function bandLabel(band: number, edges: readonly number[]): string {
  if (band === 0) return `< ${edges[0]}`
  if (band === edges.length) return `≥ ${edges[edges.length - 1]}`
  return `${edges[band - 1]}–${edges[band]}`
}

export function RoomView({ state, dispatch, showMap = false, soundTimeMs = null }: Props) {
  const { room, speakers, listeners, selectedId } = state
  const svgRef = useRef<SVGSVGElement>(null)
  /** Pointer position minus item position at the start of a drag, in metres. */
  const drag = useRef<{ kind: Kind; id: string; offset: Point } | null>(null)

  const scale = useMemo(() => fitScale(room, BOX_W, BOX_H, PAD), [room])
  const roomWpx = room.widthM * scale.pxPerM
  const roomLpx = room.lengthM * scale.pxPerM
  const viewW = roomWpx + 2 * PAD
  const viewH = roomLpx + 2 * PAD
  const step = gridStepM(room)
  const report = state.activeListenerId ? listenerReport(state, state.activeListenerId) : null
  const delays = appliedDelaysMs(state)
  const [probe, setProbe] = useState<{ x: number; y: number; level: number | null } | null>(null)
  // useId can contain characters that are awkward inside url(#…), so keep letters and digits only.
  const clipId = `room-clip-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const toPx = (p: { x: number; y: number }) => roomToSvg(p, scale)
  const svgPoints = (ps: readonly { x: number; y: number }[]) =>
    ps
      .map((p) => {
        const q = toPx(p)
        return `${q.x},${q.y}`
      })
      .join(' ')
  const showSound = soundTimeMs !== null && soundTimeMs > 0
  const plane = soundPlaneHeightM(state)
  const fronts = showSound ? soundFronts(state, soundTimeMs, plane) : []
  const frontRef = showSound ? soundFrontReferenceDb(state) : null
  const firstArrivals = useMemo(
    () => new Map(state.listeners.map((l) => [l.id, firstArrivalMs(state, l.id)])),
    [state],
  )

  // Loudness map as horizontal runs of cells in the same band (far fewer shapes than one per cell).
  // Worked out only when the room changes, not on every frame of the sound travel animation.
  const { mapRuns, edges } = useMemo(() => {
    const mapRuns: { key: string; x: number; y: number; w: number; h: number; band: number }[] = []
    let edges: number[] = []
    if (showMap) {
      const map = loudnessMap(state)
      edges = bandEdges(map.levels)
      for (let r = 0; r < map.rows; r++) {
        let c = 0
        while (c < map.cols) {
          const level = map.levels[r * map.cols + c]
          const band = level === null ? -1 : bandIndex(level, edges)
          let end = c + 1
          while (end < map.cols) {
            const next = map.levels[r * map.cols + end]
            if ((next === null ? -1 : bandIndex(next, edges)) !== band) break
            end++
          }
          if (band >= 0) {
            const topLeft = roomToSvg({ x: c * map.cellWM, y: (r + 1) * map.cellLM }, scale)
            mapRuns.push({
              key: `${r}-${c}`,
              x: topLeft.x,
              y: topLeft.y,
              w: (end - c) * map.cellWM * scale.pxPerM,
              h: map.cellLM * scale.pxPerM,
              band,
            })
          }
          c = end
        }
      }
    }
    return { mapRuns, edges }
  }, [state, showMap, scale])

  function handleProbe(e: PointerEvent<SVGSVGElement>) {
    if (!showMap) return
    const p = pointerToRoom(e)
    if (!p || p.x < 0 || p.y < 0 || p.x > room.widthM || p.y > room.lengthM) {
      setProbe(null)
      return
    }
    setProbe({ x: p.x, y: p.y, level: levelAt(state, p.x, p.y) })
  }
  const unset = unsetDelayIds(state)

  /** Mouse/touch position in room metres. */
  function pointerToRoom(e: PointerEvent): Point | null {
    const ctm = svgRef.current?.getScreenCTM()
    if (!ctm) return null
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    return svgToRoom({ x: p.x, y: p.y }, scale)
  }

  function startDrag(e: PointerEvent<SVGGElement>, kind: Kind, id: string, at: Point) {
    e.stopPropagation()
    dispatch({ type: 'select', id })
    const p = pointerToRoom(e)
    if (!p) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { kind, id, offset: { x: p.x - at.x, y: p.y - at.y } }
  }

  function moveDrag(e: PointerEvent<SVGGElement>) {
    if (!drag.current) return
    const p = pointerToRoom(e)
    if (!p) return
    const { kind, id, offset } = drag.current
    dispatch(moveAction(kind, id, p.x - offset.x, p.y - offset.y))
  }

  function endDrag() {
    drag.current = null
  }

  function handleKey(e: KeyboardEvent<SVGGElement>, kind: Kind, id: string, at: Point) {
    const nudge = e.shiftKey ? 1 : 0.1
    const moves: Record<string, Point> = {
      ArrowLeft: { x: -nudge, y: 0 },
      ArrowRight: { x: nudge, y: 0 },
      ArrowUp: { x: 0, y: nudge },
      ArrowDown: { x: 0, y: -nudge },
    }
    const m = moves[e.key]
    if (m) {
      e.preventDefault()
      dispatch(moveAction(kind, id, at.x + m.x, at.y + m.y))
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      dispatch(kind === 'speaker' ? { type: 'removeSpeaker', id } : { type: 'removeListener', id })
    }
  }

  // Line i sits at i × step (multiplying avoids drift from repeated adding).
  const linesUpTo = (sideM: number) =>
    Array.from({ length: Math.floor(sideM / step + 1e-9) + 1 }, (_, i) => i * step)
  const xLines = linesUpTo(room.widthM)
  const yLines = linesUpTo(room.lengthM)

  const origin = roomToSvg({ x: 0, y: 0 }, scale)
  const topRight = roomToSvg({ x: room.widthM, y: room.lengthM }, scale)

  return (
    <>
    <svg
      ref={svgRef}
      className="room"
      viewBox={`0 0 ${viewW} ${viewH}`}
      role="group"
      aria-label={`Room, ${formatM(room.widthM)} wide by ${formatM(room.lengthM)} long, ${speakers.length} speakers, ${listeners.length} listeners`}
      onPointerDown={() => dispatch({ type: 'select', id: null })}
      onPointerMove={handleProbe}
      onPointerLeave={() => setProbe(null)}
    >
      {/* Floor */}
      <rect className="room-floor" x={PAD} y={PAD} width={roomWpx} height={roomLpx} />

      {/* Loudness map */}
      {showMap && (
        <g aria-hidden="true" shapeRendering="crispEdges">
          {mapRuns.map((run) => (
            <rect key={run.key} className={`map-band map-band-${run.band}`} x={run.x} y={run.y} width={run.w} height={run.h} />
          ))}
        </g>
      )}

      {/* Grid and tick labels */}
      {xLines.map((x) => {
        const px = roomToSvg({ x, y: 0 }, scale).x
        return (
          <g key={`x${x}`}>
            <line className="room-grid" x1={px} y1={PAD} x2={px} y2={PAD + roomLpx} />
            <text className="room-tick" x={px} y={origin.y + 16} textAnchor="middle">
              {+x.toFixed(2)}
            </text>
          </g>
        )
      })}
      {yLines.map((y) => {
        const py = roomToSvg({ x: 0, y }, scale).y
        return (
          <g key={`y${y}`}>
            <line className="room-grid" x1={PAD} y1={py} x2={PAD + roomWpx} y2={py} />
            <text className="room-tick" x={PAD - 8} y={py + 4} textAnchor="end">
              {+y.toFixed(2)}
            </text>
          </g>
        )
      })}

      {/* Sound fronts: each speaker's direct sound where it passes ear height. Stopped at the walls (no reflections). */}
      {showSound && frontRef !== null && (
        <g aria-hidden="true">
          <clipPath id={clipId}>
            <rect x={PAD} y={PAD} width={roomWpx} height={roomLpx} />
          </clipPath>
          <g clipPath={`url(#${clipId})`}>
            {fronts.flatMap((f) =>
              ringRuns(f.segments, frontRef).map((run) => (
                <polyline
                  key={`${f.speakerId}-${run.fromDeg}`}
                  className={`front${f.role === 'delay' ? ' is-delay' : ''}`}
                  points={svgPoints(segmentPoints(f.centre, f.ringRadiusM!, plane, run))}
                  style={{ opacity: run.opacity }}
                />
              )),
            )}
          </g>
        </g>
      )}

      {/* Walls */}
      <rect className="room-walls" x={PAD} y={PAD} width={roomWpx} height={roomLpx} />

      {/* Size labels */}
      <text className="room-size" x={PAD + roomWpx / 2} y={topRight.y - 12} textAnchor="middle">
        {formatM(room.widthM)}
      </text>
      <text
        className="room-size"
        x={topRight.x + 14}
        y={PAD + roomLpx / 2}
        textAnchor="middle"
        transform={`rotate(90 ${topRight.x + 14} ${PAD + roomLpx / 2})`}
      >
        {formatM(room.lengthM)}
      </text>
      <text className="room-tick" x={viewW - PAD} y={viewH - 10} textAnchor="end">
        Grid: {step} m · x across, y along · (0, 0) bottom-left
      </text>

      {speakers.length === 0 && (
        <text className="room-empty" x={PAD + roomWpx / 2} y={PAD + roomLpx / 2} textAnchor="middle">
          No speakers yet. Press “Add speaker”.
        </text>
      )}

      {/* Sound paths from the selected listener to each speaker */}
      {report &&
        report.rows.map((r) => {
          const sp = speakers.find((s) => s.id === r.speakerId)
          if (!sp) return null
          const a = roomToSvg({ x: sp.xM, y: sp.yM }, scale)
          const b = roomToSvg({ x: report.listener.xM, y: report.listener.yM }, scale)
          return (
            <g key={`path-${r.speakerId}`} aria-hidden="true">
              <line className={`sound-path${r.status === 'ok' ? '' : ' is-silent'}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
              <text className="path-label" x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 6} textAnchor="middle">
                {formatM(r.distanceM)}
              </text>
            </g>
          )
        })}

      {/* Speakers */}
      {speakers.map((s) => {
        const at = { x: s.xM, y: s.yM }
        const p = roomToSvg(at, scale)
        const selected = s.id === selectedId
        // Delay speakers are drawn as diamonds, so they differ from mains in black and white too.
        const diamond = s.role === 'delay' ? `rotate(45 ${p.x} ${p.y})` : undefined
        const model = findModel(state, s.modelId)
        const overRated = isOverRated(s, model)
        const delayText =
          s.role !== 'delay' ? undefined : unset.has(s.id) ? 'delay not set' : `delay ${formatMs(delays.get(s.id) ?? 0)}`
        const detail = [
          model ? model.model : 'model missing',
          s.powerW === 0 ? 'no output' : formatW(s.powerW),
          ...(s.trimDb !== 0 ? [`trim ${formatTrim(s.trimDb)}`] : []),
          ...(overRated ? ['over rating'] : []),
          ...(delayText !== undefined ? [delayText] : []),
        ].join(', ')
        return (
          <g
            key={s.id}
            className={`speaker${s.role === 'delay' ? ' is-delay' : ''}${selected ? ' is-selected' : ''}`}
            tabIndex={0}
            role="button"
            aria-pressed={selected}
            aria-label={`${displayName(s.name)}, ${s.role} speaker, ${detail}, at ${formatM(s.xM)} across, ${formatM(s.yM)} along. Drag or use arrow keys to move, Delete to remove.`}
            onPointerDown={(e) => startDrag(e, 'speaker', s.id, at)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onFocus={() => dispatch({ type: 'select', id: s.id })}
            onKeyDown={(e) => handleKey(e, 'speaker', s.id, at)}
          >
            {/* Coverage wedge for the selected speaker: aim ± half its horizontal coverage. */}
            {selected && model && (
              <path
                className="coverage-wedge"
                d={wedgePath(p, s.aimDeg, model.coverageHorizontalDeg)}
                aria-hidden="true"
              />
            )}
            {/* The space the speaker box takes up, true size; the thick edge is its front. */}
            {(() => {
              const box = speakerFootprint(at, s.aimDeg)
              const f0 = toPx(box[0])
              const f1 = toPx(box[1])
              return (
                <g aria-hidden="true">
                  <polygon className="body-outline" points={svgPoints(box)} />
                  <line className="body-front" x1={f0.x} y1={f0.y} x2={f1.x} y2={f1.y} />
                </g>
              )
            })()}
            {/* Aim: a short line in the direction the speaker points. */}
            <line
              className="aim-line"
              x1={p.x}
              y1={p.y}
              x2={p.x + directionFromBearing(s.aimDeg).x * AIM_PX}
              y2={p.y - directionFromBearing(s.aimDeg).y * AIM_PX}
              aria-hidden="true"
            />
            {/* Larger invisible target makes it easier to grab on touch screens. */}
            <circle className="speaker-hit" cx={p.x} cy={p.y} r={SPEAKER_PX} />
            {selected && (
              <rect
                className="speaker-ring"
                x={p.x - SPEAKER_PX / 2 - 5}
                y={p.y - SPEAKER_PX / 2 - 5}
                width={SPEAKER_PX + 10}
                height={SPEAKER_PX + 10}
                rx={3}
                transform={diamond}
              />
            )}
            <rect
              className="speaker-box"
              x={p.x - SPEAKER_PX / 2}
              y={p.y - SPEAKER_PX / 2}
              width={SPEAKER_PX}
              height={SPEAKER_PX}
              rx={2}
              transform={diamond}
            />
            <text className="speaker-label" x={p.x} y={p.y - SPEAKER_PX / 2 - 22} textAnchor="middle">
              {displayName(s.name)}
              {s.linkGroup ? ` · link ${s.linkGroup}` : ''}
            </text>
            <text
              className={`speaker-detail${overRated || !model ? ' is-warning' : ''}`}
              x={p.x}
              y={p.y - SPEAKER_PX / 2 - 8}
              textAnchor="middle"
            >
              {detail}
            </text>
          </g>
        )
      })}

      {/* Listeners */}
      {listeners.map((l) => {
        const at = { x: l.xM, y: l.yM }
        const p = roomToSvg(at, scale)
        const selected = l.id === selectedId
        const first = showSound ? (firstArrivals.get(l.id) ?? null) : null
        const reached = first !== null && soundTimeMs !== null && soundTimeMs >= first
        return (
          <g
            key={l.id}
            className={`listener${selected ? ' is-selected' : ''}${reached ? ' is-reached' : ''}`}
            tabIndex={0}
            role="button"
            aria-pressed={selected}
            aria-label={`${displayName(l.name)}, listener at ${formatM(l.xM)} across, ${formatM(l.yM)} along. Drag or use arrow keys to move, Delete to remove.`}
            onPointerDown={(e) => startDrag(e, 'listener', l.id, at)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onFocus={() => dispatch({ type: 'select', id: l.id })}
            onKeyDown={(e) => handleKey(e, 'listener', l.id, at)}
          >
            {/* The space the listener takes up: shoulder width, true size. */}
            <circle
              className="body-outline"
              cx={p.x}
              cy={p.y}
              r={listenerBody({ ...at, z: l.earHeightM }).radiusM * scale.pxPerM}
              aria-hidden="true"
            />
            <circle className="speaker-hit" cx={p.x} cy={p.y} r={LISTENER_R + 8} />
            {selected && <circle className="listener-ring" cx={p.x} cy={p.y} r={LISTENER_R + 6} />}
            <circle className="listener-dot" cx={p.x} cy={p.y} r={LISTENER_R} />
            <text className="speaker-label" x={p.x} y={p.y - LISTENER_R - 10} textAnchor="middle">
              {displayName(l.name)}
            </text>
          </g>
        )
      })}
    </svg>
    {showMap && (
      <div className="map-legend">
        <p className="map-legend-title">
          Predicted level at 1.7 m ear height (dB, direct sound only). Each colour is a 3 dB step.
        </p>
        <ul className="map-swatches">
          {Array.from({ length: BAND_COUNT }, (_, band) => (
            <li key={band}>
              <span className={`map-swatch map-band-${band}`} aria-hidden="true" />
              {bandLabel(band, edges)}
            </li>
          ))}
        </ul>
        <p className="hint">
          {probe
            ? `At ${formatM(probe.x)} across, ${formatM(probe.y)} along: ${probe.level === null ? 'no sound' : formatDb(probe.level)}`
            : 'Point at the room to read the level at that spot. Above 85 dB gets the hearing warning.'}
        </p>
      </div>
    )}
    </>
  )
}
