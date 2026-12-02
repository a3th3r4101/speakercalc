import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { fitScale, gridStepM, roomToSvg, svgToRoom, type Point } from '../acoustics/geometry'
import { findModel, type RoomAction, type RoomState } from '../state/room'
import { displayName, formatM, formatW } from './format'

/** The drawing is laid out in this box; CSS then scales it to fit the screen. */
const BOX_W = 800
const BOX_H = 560
const PAD = 48
const SPEAKER_PX = 18

interface Props {
  state: RoomState
  dispatch: (a: RoomAction) => void
}

export function RoomView({ state, dispatch }: Props) {
  const { room, speakers, selectedId } = state
  const svgRef = useRef<SVGSVGElement>(null)
  /** Pointer position minus speaker position at the start of a drag, in metres. */
  const drag = useRef<{ id: string; offset: Point } | null>(null)

  const scale = fitScale(room, BOX_W, BOX_H, PAD)
  const roomWpx = room.widthM * scale.pxPerM
  const roomLpx = room.lengthM * scale.pxPerM
  const viewW = roomWpx + 2 * PAD
  const viewH = roomLpx + 2 * PAD
  const step = gridStepM(room)

  /** Mouse/touch position in room metres. */
  function pointerToRoom(e: PointerEvent): Point | null {
    const ctm = svgRef.current?.getScreenCTM()
    if (!ctm) return null
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    return svgToRoom({ x: p.x, y: p.y }, scale)
  }

  function startDrag(e: PointerEvent<SVGGElement>, id: string, at: Point) {
    e.stopPropagation()
    dispatch({ type: 'select', id })
    const p = pointerToRoom(e)
    if (!p) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id, offset: { x: p.x - at.x, y: p.y - at.y } }
  }

  function moveDrag(e: PointerEvent<SVGGElement>) {
    if (!drag.current) return
    const p = pointerToRoom(e)
    if (!p) return
    const { id, offset } = drag.current
    dispatch({ type: 'moveSpeaker', id, xM: p.x - offset.x, yM: p.y - offset.y })
  }

  function endDrag() {
    drag.current = null
  }

  function handleKey(e: KeyboardEvent<SVGGElement>, id: string, at: Point) {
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
      dispatch({ type: 'moveSpeaker', id, xM: at.x + m.x, yM: at.y + m.y })
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      dispatch({ type: 'removeSpeaker', id })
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
    <svg
      ref={svgRef}
      className="room"
      viewBox={`0 0 ${viewW} ${viewH}`}
      role="group"
      aria-label={`Room, ${formatM(room.widthM)} wide by ${formatM(room.lengthM)} long, ${speakers.length} speakers`}
      onPointerDown={() => dispatch({ type: 'select', id: null })}
    >
      {/* Floor */}
      <rect className="room-floor" x={PAD} y={PAD} width={roomWpx} height={roomLpx} />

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

      {/* Speakers */}
      {speakers.map((s) => {
        const at = { x: s.xM, y: s.yM }
        const p = roomToSvg(at, scale)
        const selected = s.id === selectedId
        const model = findModel(state, s.modelId)
        const overRated = model !== undefined && s.powerW > model.powerContinuousW
        const detail = [
          model ? model.model : 'model missing',
          s.powerW === 0 ? 'no output' : formatW(s.powerW),
          ...(overRated ? ['over rating'] : []),
        ].join(', ')
        return (
          <g
            key={s.id}
            className={`speaker${selected ? ' is-selected' : ''}`}
            tabIndex={0}
            role="button"
            aria-pressed={selected}
            aria-label={`${displayName(s.name)}, ${detail}, at ${formatM(s.xM)} across, ${formatM(s.yM)} along. Drag or use arrow keys to move, Delete to remove.`}
            onPointerDown={(e) => startDrag(e, s.id, at)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onFocus={() => dispatch({ type: 'select', id: s.id })}
            onKeyDown={(e) => handleKey(e, s.id, at)}
          >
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
              />
            )}
            <rect
              className="speaker-box"
              x={p.x - SPEAKER_PX / 2}
              y={p.y - SPEAKER_PX / 2}
              width={SPEAKER_PX}
              height={SPEAKER_PX}
              rx={2}
            />
            <text className="speaker-label" x={p.x} y={p.y - SPEAKER_PX / 2 - 22} textAnchor="middle">
              {displayName(s.name)}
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
    </svg>
  )
}
