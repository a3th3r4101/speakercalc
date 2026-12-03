import { describe, expect, it } from 'vitest'
import { DEFAULT_SLOWDOWN, initialPlaybackState, playbackReducer, type PlaybackAction, type PlaybackState } from './playback'

function run(...actions: PlaybackAction[]): PlaybackState {
  return actions.reduce(playbackReducer, initialPlaybackState)
}

describe('sound travel clock', () => {
  it('starts paused at 0 ms', () => {
    expect(initialPlaybackState).toEqual({ playing: false, timeMs: 0, slowdown: DEFAULT_SLOWDOWN })
  })

  it('runs sound time slower than screen time by the slow-motion factor', () => {
    const s = run({ type: 'play', endMs: 100 }, { type: 'tick', realMs: 1000, endMs: 100 })
    expect(s.timeMs).toBeCloseTo(1000 / DEFAULT_SLOWDOWN, 9)
    const fast = run({ type: 'setSlowdown', slowdown: 20 }, { type: 'play', endMs: 100 }, { type: 'tick', realMs: 1000, endMs: 100 })
    expect(fast.timeMs).toBeCloseTo(1000 / 20, 9)
  })

  it('does not move while paused', () => {
    expect(run({ type: 'tick', realMs: 1000, endMs: 100 }).timeMs).toBe(0)
  })

  it('stops at the end, and playing again starts from the beginning', () => {
    const end = run({ type: 'play', endMs: 50 }, { type: 'tick', realMs: 1e6, endMs: 50 })
    expect(end).toMatchObject({ playing: false, timeMs: 50 })
    expect(playbackReducer(end, { type: 'play', endMs: 50 })).toMatchObject({ playing: true, timeMs: 0 })
  })

  it('seeks within 0 to the end and ignores bad numbers', () => {
    expect(run({ type: 'seek', timeMs: 30, endMs: 50 }).timeMs).toBe(30)
    expect(run({ type: 'seek', timeMs: 80, endMs: 50 }).timeMs).toBe(50)
    expect(run({ type: 'seek', timeMs: -5, endMs: 50 }).timeMs).toBe(0)
    expect(run({ type: 'seek', timeMs: Number.NaN, endMs: 50 }).timeMs).toBe(0)
  })

  it('only accepts the listed slow-motion factors', () => {
    expect(run({ type: 'setSlowdown', slowdown: 7 }).slowdown).toBe(DEFAULT_SLOWDOWN)
  })

  it('will not play when there is nothing to play', () => {
    expect(run({ type: 'play', endMs: 0 }).playing).toBe(false)
  })
})
