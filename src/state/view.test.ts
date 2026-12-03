import { describe, expect, it } from 'vitest'
import { DEFAULT_PITCH_DEG, DEFAULT_YAW_DEG, MAX_PITCH_DEG, MIN_PITCH_DEG } from '../acoustics/geometry'
import { initialViewState, viewReducer, type ViewAction, type ViewState } from './view'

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
