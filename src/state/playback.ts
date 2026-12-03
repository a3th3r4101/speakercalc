/**
 * The sound travel animation's clock. Sound time runs in ms; the slow-motion
 * factor says how many ms of screen time one ms of sound takes. Screen-only
 * state, kept apart from the room.
 */

/** Slow-motion choices: screen ms per sound ms. */
export const SLOWDOWNS = [20, 50, 100, 200] as const
export const DEFAULT_SLOWDOWN = 100

export interface PlaybackState {
  playing: boolean
  /** Sound time, ms after the main speakers start. */
  timeMs: number
  slowdown: number
}

export type PlaybackAction =
  | { type: 'play'; endMs: number }
  | { type: 'pause' }
  /** realMs of screen time has passed. */
  | { type: 'tick'; realMs: number; endMs: number }
  | { type: 'seek'; timeMs: number; endMs: number }
  | { type: 'setSlowdown'; slowdown: number }
  | { type: 'restart' }

export const initialPlaybackState: PlaybackState = { playing: false, timeMs: 0, slowdown: DEFAULT_SLOWDOWN }

function clampTime(timeMs: number, endMs: number): number {
  return Math.min(Math.max(timeMs, 0), Math.max(endMs, 0))
}

export function playbackReducer(state: PlaybackState, action: PlaybackAction): PlaybackState {
  switch (action.type) {
    case 'play':
      if (!(action.endMs > 0)) return state
      // Playing from the end starts again from the beginning.
      return { ...state, playing: true, timeMs: state.timeMs >= action.endMs ? 0 : state.timeMs }
    case 'pause':
      return { ...state, playing: false }
    case 'tick': {
      if (!state.playing || !Number.isFinite(action.realMs) || action.realMs <= 0) return state
      const timeMs = state.timeMs + action.realMs / state.slowdown
      if (timeMs >= action.endMs) return { ...state, playing: false, timeMs: Math.max(action.endMs, 0) }
      return { ...state, timeMs }
    }
    case 'seek':
      if (!Number.isFinite(action.timeMs)) return state
      return { ...state, timeMs: clampTime(action.timeMs, action.endMs) }
    case 'setSlowdown':
      return (SLOWDOWNS as readonly number[]).includes(action.slowdown) ? { ...state, slowdown: action.slowdown } : state
    case 'restart':
      return { ...state, timeMs: 0 }
  }
}
