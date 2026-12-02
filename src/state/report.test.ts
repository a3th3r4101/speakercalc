import { describe, expect, it } from 'vitest'
import { splAtDistanceDb } from '../acoustics/acoustics'
import { listenerReport } from './report'
import { initialRoomState, roomReducer, type RoomAction, type RoomState } from './room'

function run(...actions: RoomAction[]): RoomState {
  return actions.reduce(roomReducer, initialRoomState)
}

/** One EX-12 speaker and one listener, both at 1.7 m, 8 m apart along x. */
function exerciseOneRoom(...more: RoomAction[]): RoomState {
  return run(
    { type: 'addSpeaker' },
    { type: 'moveSpeaker', id: 'speaker-1', xM: 2, yM: 6 },
    { type: 'setSpeakerHeight', id: 'speaker-1', heightM: 1.7 },
    { type: 'setSpeakerPower', id: 'speaker-1', powerW: 100 },
    { type: 'addListener' },
    { type: 'moveListener', id: 'listener-1', xM: 10, yM: 6 },
    ...more,
  )
}

describe('listener report', () => {
  it('is null for an unknown listener', () => {
    expect(listenerReport(initialRoomState, 'listener-9')).toBeNull()
  })

  it('gives each speaker its distance and level, and the total', () => {
    const r = listenerReport(exerciseOneRoom(), 'listener-1')!
    expect(r.rows).toHaveLength(1)
    expect(r.rows[0].distanceM).toBeCloseTo(8, 9)
    // Same function as milestone 1, so the screen shows what the tests check.
    expect(r.rows[0].splDb).toBeCloseTo(splAtDistanceDb(97, 100, 8), 9)
    expect(r.totalDb).toBeCloseTo(splAtDistanceDb(97, 100, 8), 9)
    expect(r.rows[0].status).toBe('ok')
  })

  it('warns when the total is above 85 dB', () => {
    expect(listenerReport(exerciseOneRoom(), 'listener-1')!.tooLoud).toBe(true)
    const quiet = exerciseOneRoom({ type: 'setSpeakerPower', id: 'speaker-1', powerW: 0.001 })
    expect(listenerReport(quiet, 'listener-1')!.tooLoud).toBe(false)
  })

  it('marks a 0 W speaker as no output and leaves it out of the total', () => {
    const r = listenerReport(exerciseOneRoom({ type: 'setSpeakerPower', id: 'speaker-1', powerW: 0 }), 'listener-1')!
    expect(r.rows[0].status).toBe('no-output')
    expect(r.rows[0].splDb).toBeNull()
    expect(r.totalDb).toBeNull()
    expect(r.tooLoud).toBe(false)
  })

  it('marks a speaker whose model is missing and leaves it out of the total', () => {
    const other = { ...initialRoomState.library[1], id: 'only-model' }
    const r = listenerReport(
      exerciseOneRoom({ type: 'loadLibrary', models: [other], source: 'x.json' }),
      'listener-1',
    )!
    expect(r.rows[0].status).toBe('model-missing')
    expect(r.rows[0].distanceM).toBeCloseTo(8, 9)
    expect(r.totalDb).toBeNull()
  })

  it('counts a distance under 1 m as 1 m in the formula', () => {
    const r = listenerReport(exerciseOneRoom({ type: 'moveListener', id: 'listener-1', xM: 2.5, yM: 6 }), 'listener-1')!
    expect(r.rows[0].distanceM).toBeCloseTo(0.5, 9)
    expect(r.rows[0].formulaDistanceM).toBe(1)
  })
})
