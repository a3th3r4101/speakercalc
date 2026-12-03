/**
 * How the room is shown: the flat plan or the 3D view, and which way the 3D
 * view is turned. Screen-only state, kept apart from the room itself.
 */
import { DEFAULT_PITCH_DEG, DEFAULT_YAW_DEG, clampPitchDeg } from '../acoustics/geometry'
import { normaliseDeg } from './room'

export type ViewMode = 'plan' | '3d'

export interface ViewState {
  mode: ViewMode
  /** Turn of the room about its centre, 0 to 360°. */
  yawDeg: number
  /** Tilt: 5° nearly side on, 90° straight down. */
  pitchDeg: number
}

export type ViewAction =
  | { type: 'setMode'; mode: ViewMode }
  | { type: 'turn'; yawDeg: number; pitchDeg: number }
  | { type: 'resetView' }

export const initialViewState: ViewState = {
  mode: 'plan',
  yawDeg: DEFAULT_YAW_DEG,
  pitchDeg: DEFAULT_PITCH_DEG,
}

export function viewReducer(state: ViewState, action: ViewAction): ViewState {
  switch (action.type) {
    case 'setMode':
      return action.mode === 'plan' || action.mode === '3d' ? { ...state, mode: action.mode } : state
    case 'turn':
      if (!Number.isFinite(action.yawDeg) || !Number.isFinite(action.pitchDeg)) return state
      return {
        ...state,
        yawDeg: normaliseDeg(state.yawDeg + action.yawDeg),
        pitchDeg: clampPitchDeg(state.pitchDeg + action.pitchDeg),
      }
    case 'resetView':
      return { ...state, yawDeg: DEFAULT_YAW_DEG, pitchDeg: DEFAULT_PITCH_DEG }
  }
}
