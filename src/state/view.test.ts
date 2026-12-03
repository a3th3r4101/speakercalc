import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PITCH_DEG,
  DEFAULT_YAW_DEG,
  MAX_PITCH_DEG,
  MIN_PITCH_DEG,
  boxCorners,
  fitView3d,
  roomToSvg3d,
} from '../acoustics/geometry'
import { dragTurn, initialViewState, keyTurn, viewReducer, type ViewAction, type ViewState } from './view'

function run(...actions: ViewAction[]): ViewState {
  return actions.reduce(viewReducer, initialViewState)
}

describe('room view', () => {
  it('starts on the plan with the default 3D angle ready', () => {
    expect(initialViewState).toEqual({ mode: 'plan', yawDeg: DEFAULT_YAW_DEG, pitchDeg: DEFAULT_PITCH_DEG })
  })

  it('switches between plan and 3D and ignores anything else', () => {
    expect(run({ type: 'setMode', mode: '3d' }).mode).toBe('3d')
    expect(run({ type: 'setMode', mode: '3d' }, { type: 'setMode', mode: 'plan' }).mode).toBe('plan')
    expect(run({ type: 'setMode', mode: 'side' as never }).mode).toBe('plan')
  })

  it('turns the view, keeping the turn within 0 to 360°', () => {
    const s = run({ type: 'turn', yawDeg: 350, pitchDeg: 0 })
    expect(s.yawDeg).toBeCloseTo(normalised(DEFAULT_YAW_DEG + 350), 9)
    expect(run({ type: 'turn', yawDeg: -DEFAULT_YAW_DEG - 10, pitchDeg: 0 }).yawDeg).toBeCloseTo(350, 9)
  })

  it('never tips past straight down or below nearly side on', () => {
    expect(run({ type: 'turn', yawDeg: 0, pitchDeg: 500 }).pitchDeg).toBe(MAX_PITCH_DEG)
    expect(run({ type: 'turn', yawDeg: 0, pitchDeg: -500 }).pitchDeg).toBe(MIN_PITCH_DEG)
  })

  it('ignores a turn that is not a number', () => {
    expect(run({ type: 'turn', yawDeg: Number.NaN, pitchDeg: 5 })).toEqual(initialViewState)
  })

  it('resets the angle but stays in 3D', () => {
    const s = run({ type: 'setMode', mode: '3d' }, { type: 'turn', yawDeg: 40, pitchDeg: 30 }, { type: 'resetView' })
    expect(s).toEqual({ mode: '3d', yawDeg: DEFAULT_YAW_DEG, pitchDeg: DEFAULT_PITCH_DEG })
  })
})

function normalised(deg: number): number {
  return ((deg % 360) + 360) % 360
}

describe('turning the 3D view by hand', () => {
  const box = { widthM: 20, lengthM: 12, heightM: 5 }

  /** The floor corner nearest you, on screen, after a turn from the default view. */
  function nearestCorner(turn: { yawDeg: number; pitchDeg: number }) {
    const s = viewReducer(initialViewState, { type: 'turn', ...turn })
    // Keep the scale fixed so only the turn moves the corner.
    const v = { ...fitView3d(box, s.yawDeg, s.pitchDeg, 800, 560, 48), pxPerM: 20, originPx: { x: 400, y: 280 } }
    const floor = boxCorners(box).slice(0, 4).map((c) => roomToSvg3d(c, v))
    return floor.reduce((a, b) => (b.depthM < a.depthM ? b : a))
  }

  it('moves the near side of the room the way you drag', () => {
    const still = nearestCorner({ yawDeg: 0, pitchDeg: 0 })
    expect(nearestCorner(dragTurn(10, 0)).x).toBeGreaterThan(still.x)
    expect(nearestCorner(dragTurn(-10, 0)).x).toBeLessThan(still.x)
    expect(nearestCorner(dragTurn(0, 10)).y).toBeGreaterThan(still.y)
  })

  it('turns with the arrow keys like a drag, further with Shift, and ignores other keys', () => {
    expect(keyTurn('ArrowRight', false)!.yawDeg).toBeGreaterThan(0)
    expect(keyTurn('ArrowLeft', false)!.yawDeg).toBeLessThan(0)
    expect(keyTurn('ArrowUp', false)!.pitchDeg).toBeGreaterThan(0)
    expect(Math.abs(keyTurn('ArrowRight', true)!.yawDeg)).toBeGreaterThan(Math.abs(keyTurn('ArrowRight', false)!.yawDeg))
    expect(keyTurn('a', false)).toBeNull()
  })
})
