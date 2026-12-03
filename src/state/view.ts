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

/** Degrees the view turns per pixel dragged, and per arrow key press (Shift: more). */
export const DRAG_DEG_PER_PX = 0.4
export const KEY_STEP_DEG = 5
export const KEY_BIG_STEP_DEG = 15

/**
 * The turn for a drag of dxPx right and dyPx down. The room follows the
 * pointer: drag right and the near side moves right; drag down and you look
 * down on it more.
 */
export function dragTurn(dxPx: number, dyPx: number): { yawDeg: number; pitchDeg: number } {
  return { yawDeg: dxPx * DRAG_DEG_PER_PX, pitchDeg: dyPx * DRAG_DEG_PER_PX }
}

/**
 * The turn for an arrow key, or null for any other key. Left and right turn
 * the room like a drag left or right. Up looks down on it more, Down more
 * from the side.
 */
export function keyTurn(key: string, shift: boolean): { yawDeg: number; pitchDeg: number } | null {
  const n = shift ? KEY_BIG_STEP_DEG : KEY_STEP_DEG
  switch (key) {
    case 'ArrowLeft':
      return { yawDeg: -n, pitchDeg: 0 }
    case 'ArrowRight':
      return { yawDeg: n, pitchDeg: 0 }
    case 'ArrowUp':
      return { yawDeg: 0, pitchDeg: n }
    case 'ArrowDown':
      return { yawDeg: 0, pitchDeg: -n }
    default:
      return null
  }
}
