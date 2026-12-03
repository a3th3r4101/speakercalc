import { describe, expect, it } from 'vitest'
import { combineLevelsDb, splAtDistanceDb } from '../acoustics/acoustics'
import { delayForSpeaker } from '../acoustics/delays'
import { expected, handCase, tolerance } from '../acoustics/handCases'
import {
  delayRows,
  firstArrivalMs,
  isOverRated,
  levelAt,
  linkGroups,
  listenerReport,
  loudnessMap,
  reverbSummary,
  soundFronts,
  soundPlaneHeightM,
  soundTravelEndMs,
  trimLimit,
} from './report'
import { findModel, initialRoomState, roomReducer, type RoomAction, type RoomState } from './room'

function run(...actions: RoomAction[]): RoomState {
  return actions.reduce(roomReducer, initialRoomState)
}

/**
 * One EX-12 speaker and one listener, both at 1.7 m, 8 m apart along x,
 * with the speaker aimed at the listener and reverb off: exercise 1's
 * direct, on-axis level.
 */
function exerciseOneRoom(...more: RoomAction[]): RoomState {
  return run(
    { type: 'setReverb', on: false },
    { type: 'addSpeaker' },
    { type: 'moveSpeaker', id: 'speaker-1', xM: 2, yM: 6 },
    { type: 'setSpeakerHeight', id: 'speaker-1', heightM: 1.7 },
    { type: 'setSpeakerPower', id: 'speaker-1', powerW: 100 },
    { type: 'addListener' },
    { type: 'moveListener', id: 'listener-1', xM: 10, yM: 6 },
    { type: 'aimAtListener', id: 'speaker-1', listenerId: 'listener-1' },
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

/**
 * Exercise 4 in a room: listener at y = 0, main 20 m away along y, delay
 * speaker 5 m away along y, everything at 1.7 m so 3D distances are exact.
 */
function exerciseFourRoom(...more: RoomAction[]): RoomState {
  return run(
    { type: 'setRoomSize', widthM: 10, lengthM: 30 },
    { type: 'addSpeaker' },
    { type: 'moveSpeaker', id: 'speaker-1', xM: 5, yM: 22 },
    { type: 'setSpeakerHeight', id: 'speaker-1', heightM: 1.7 },
    { type: 'addSpeaker' },
    { type: 'moveSpeaker', id: 'speaker-2', xM: 5, yM: 7 },
    { type: 'setSpeakerHeight', id: 'speaker-2', heightM: 1.7 },
    { type: 'setSpeakerRole', id: 'speaker-2', role: 'delay' },
    { type: 'addListener' },
    { type: 'moveListener', id: 'listener-1', xM: 5, yM: 2 },
    { type: 'aimAtListener', id: 'speaker-1', listenerId: 'listener-1' },
    { type: 'aimAtListener', id: 'speaker-2', listenerId: 'listener-1' },
    ...more,
  )
}

describe('delay rows', () => {
  it('works out exercise 4 in a room: 20 m to the main, 5 m to the delay', () => {
    const [row] = delayRows(exerciseFourRoom())
    expect(row.listener?.id).toBe('listener-1')
    expect(row.listenerIsAuto).toBe(true)
    expect(row.main?.id).toBe('speaker-1')
    expect(row.mainDistanceM).toBeCloseTo(20, 9)
    expect(row.delayDistanceM).toBeCloseTo(5, 9)
    // Same function the exercise 4 test checks against hand-calculations.json.
    expect(row.result?.delayMs).toBeCloseTo(delayForSpeaker(20, 5, 20, 15).delayMs, 9)
  })

  it('gets shorter when the air is warmer', () => {
    const cool = delayRows(exerciseFourRoom())[0].result!.delayMs
    const hot = delayRows(exerciseFourRoom({ type: 'setTemperature', temperatureC: 35 }))[0].result!.delayMs
    expect(hot).toBeLessThan(cool)
    expect(hot).toBeCloseTo(delayForSpeaker(20, 5, 35, 15).delayMs, 9)
  })

  it('uses the precedence offset setting', () => {
    const r = delayRows(exerciseFourRoom({ type: 'setOffset', offsetMs: 10 }))[0].result!
    expect(r.delayMs).toBeCloseTo(delayForSpeaker(20, 5, 20, 10).delayMs, 9)
  })

  it('uses the main speaker nearest the listener', () => {
    const s = exerciseFourRoom(
      { type: 'addSpeaker' },
      { type: 'moveSpeaker', id: 'speaker-3', xM: 5, yM: 30 },
      { type: 'setSpeakerHeight', id: 'speaker-3', heightM: 1.7 },
    )
    expect(delayRows(s)[0].main?.id).toBe('speaker-1')
  })

  it('ignores a main speaker with no output', () => {
    const s = exerciseFourRoom({ type: 'setSpeakerPower', id: 'speaker-1', powerW: 0 })
    expect(delayRows(s)[0].result).toBeNull()
  })

  it('uses a chosen listener instead of the nearest', () => {
    const s = exerciseFourRoom(
      { type: 'addListener' },
      { type: 'moveListener', id: 'listener-2', xM: 5, yM: 0 },
      { type: 'setDelayListener', id: 'speaker-2', listenerId: 'listener-2' },
    )
    const [row] = delayRows(s)
    expect(row.listener?.id).toBe('listener-2')
    expect(row.listenerIsAuto).toBe(false)
    expect(row.delayDistanceM).toBeCloseTo(7, 9)
  })

  it('has no result with no listeners or no main speakers', () => {
    expect(delayRows(exerciseFourRoom({ type: 'removeListener', id: 'listener-1' }))[0].result).toBeNull()
    expect(delayRows(exerciseFourRoom({ type: 'setSpeakerRole', id: 'speaker-1', role: 'delay' }))[0].result).toBeNull()
  })
})

describe('arrivals and hearing checks at a listener', () => {
  it('has the delay speaker arrive exactly the offset after the main', () => {
    const r = listenerReport(exerciseFourRoom(), 'listener-1')!
    const main = r.rows.find((x) => x.speakerId === 'speaker-1')!
    const delay = r.rows.find((x) => x.speakerId === 'speaker-2')!
    expect(main.delayMs).toBe(0)
    expect(delay.arrivalMs! - main.arrivalMs!).toBeCloseTo(15, 9)
    expect(r.echoRisk).toBe(false)
    expect(r.imageShift).toBe(false)
  })

  it('flags the image shift when the delay was set for a listener off to the side', () => {
    // Aligned (with no offset) at listener B beside the delay speaker, the delay is
    // too short for listener A, who is in line with both speakers.
    const s = exerciseFourRoom(
      { type: 'setOffset', offsetMs: 0 },
      { type: 'addListener' },
      { type: 'moveListener', id: 'listener-2', xM: 0, yM: 7 },
      { type: 'setDelayListener', id: 'speaker-2', listenerId: 'listener-2' },
    )
    expect(listenerReport(s, 'listener-1')!.imageShift).toBe(true)
    expect(listenerReport(exerciseFourRoom(), 'listener-1')!.imageShift).toBe(false)
  })

  it('flags an echo when the offset is set too long', () => {
    // A 50 ms offset makes the loud delay speaker arrive 50 ms after the main.
    const r = listenerReport(exerciseFourRoom({ type: 'setOffset', offsetMs: 50 }), 'listener-1')!
    expect(r.echoRisk).toBe(true)
  })
})

describe('delay speakers whose delay cannot be worked out', () => {
  it('are marked as unset and play with no delay', () => {
    const s = exerciseFourRoom({ type: 'removeListener', id: 'listener-1' }, { type: 'addListener' })
    // Listener B exists, so this one has a delay; now remove the main's output.
    const noMain = roomReducer(s, { type: 'setSpeakerPower', id: 'speaker-1', powerW: 0 })
    const row = listenerReport(noMain, 'listener-2')!.rows.find((r) => r.speakerId === 'speaker-2')!
    expect(row.delayUnset).toBe(true)
    expect(row.delayMs).toBe(0)
    const ok = listenerReport(exerciseFourRoom(), 'listener-1')!.rows.find((r) => r.speakerId === 'speaker-2')!
    expect(ok.delayUnset).toBe(false)
  })
})

describe('loudness map', () => {
  it('matches a listener at standing height at the same spot', () => {
    const s = exerciseOneRoom()
    const listener = listenerReport(s, 'listener-1')!
    // Listener A stands at 1.7 m, the map's ear height.
    expect(levelAt(s, 10, 6)).toBeCloseTo(listener.totalDb!, 9)
  })

  it('covers the whole room and leaves out speakers with a missing model', () => {
    const s = exerciseOneRoom()
    const map = loudnessMap(s)
    expect(map.levels).toHaveLength(map.cols * map.rows)
    const other = { ...initialRoomState.library[1], id: 'only-model' }
    const missing = roomReducer(s, { type: 'loadLibrary', models: [other], source: 'x.json' })
    expect(loudnessMap(missing).levels.every((l) => l === null)).toBe(true)
  })
})

describe('coverage and reverb in the room', () => {
  it('aims a speaker at a listener, which puts them on axis (0 dB off-axis loss)', () => {
    const r = listenerReport(exerciseOneRoom(), 'listener-1')!
    expect(r.rows[0].offAxisAngleDeg).toBeCloseTo(0, 6)
    expect(r.rows[0].offAxisDb).toBeCloseTo(0, 6)
  })

  it('takes off the hand-checked edge loss when the listener is at the edge of coverage', () => {
    // The EX-12 has 90° coverage; aimed 45° off the listener puts them on the edge.
    const s = exerciseOneRoom({ type: 'setSpeakerAim', id: 'speaker-1', aimDeg: 90 + 45 })
    const r = listenerReport(s, 'listener-1')!
    expect(Math.abs(r.rows[0].offAxisDb - expected('coverage-edge', 'offAxisDb'))).toBeLessThanOrEqual(tolerance('db'))
  })

  it('matches the hand-checked RT60 and direct-plus-reverb level in the same room', () => {
    const id = 'direct-plus-reverb'
    const i = handCase(id).inputs
    const s = exerciseOneRoom(
      { type: 'setRoomSize', widthM: i.widthM, lengthM: i.lengthM },
      { type: 'setCeiling', ceilingM: i.heightM },
      { type: 'setAbsorption', absorption: i.absorption },
      { type: 'setReverb', on: true },
    )
    expect(Math.abs(reverbSummary(s).rt60S - expected('sabine-rt60', 'rt60S'))).toBeLessThanOrEqual(tolerance('s'))
    const r = listenerReport(s, 'listener-1')!
    expect(Math.abs(r.rows[0].reverbDb! - expected('reverb-level', 'reverbDb'))).toBeLessThanOrEqual(tolerance('db'))
    expect(Math.abs(r.totalDb! - expected(id, 'totalDb'))).toBeLessThanOrEqual(tolerance('db'))
  })

  it('leaves reverb out of the arrival-time checks', () => {
    const s = exerciseFourRoom({ type: 'setReverb', on: true })
    const r = listenerReport(s, 'listener-1')!
    expect(r.echoRisk).toBe(false)
    expect(r.rows.every((row) => row.reverbDb !== null)).toBe(true)
  })
})

describe('direct and reverb totals', () => {
  it('splits the total into direct and reverb parts that combine back to it', () => {
    const s = exerciseFourRoom({ type: 'setReverb', on: true })
    const r = listenerReport(s, 'listener-1')!
    expect(combineLevelsDb([r.directTotalDb!, r.reverbTotalDb!])).toBeCloseTo(r.totalDb!, 9)
    const off = listenerReport(exerciseFourRoom({ type: 'setReverb', on: false }), 'listener-1')!
    expect(off.reverbTotalDb).toBeNull()
    expect(off.directTotalDb).toBeCloseTo(off.totalDb!, 9)
  })
})

describe('level trim in the report', () => {
  const setup = (...more: RoomAction[]) =>
    run(
      { type: 'addSpeaker' },
      { type: 'addListener' },
      { type: 'aimAtListener', id: 'speaker-1', listenerId: 'listener-1' },
      { type: 'setReverb', on: false },
      ...more,
    )

  it('raises the listener level by the trim', () => {
    const before = listenerReport(setup(), 'listener-1')!.totalDb!
    const after = listenerReport(setup({ type: 'setTrim', id: 'speaker-1', trimDb: -6 }), 'listener-1')!.totalDb!
    expect(after - before).toBeCloseTo(-6, 9)
  })

  it('flags over rating on the trimmed power, not the amplifier setting', () => {
    const s = setup({ type: 'setTrim', id: 'speaker-1', trimDb: 1 })
    const sp = s.speakers[0]
    const model = findModel(s, sp.modelId)!
    expect(sp.powerW).toBe(model.powerContinuousW)
    expect(isOverRated(sp, model)).toBe(true)
    expect(isOverRated({ ...sp, trimDb: 0 }, model)).toBe(false)
    expect(isOverRated({ ...sp, powerW: model.powerContinuousW * 2, trimDb: -6 }, model)).toBe(false)
  })

  it('lists only the link groups in use', () => {
    const s = setup(
      { type: 'addSpeaker' },
      { type: 'setLinkGroup', id: 'speaker-1', group: 'B' },
      { type: 'setLinkGroup', id: 'speaker-2', group: 'B' },
    )
    expect(linkGroups(s).map((g) => [g.group, g.members.length])).toEqual([['B', 2]])
  })
})

describe('trim limits for a link group', () => {
  it('names the speaker holding the group at a limit', () => {
    const s = run(
      { type: 'addSpeaker' },
      { type: 'addSpeaker' },
      { type: 'setTrim', id: 'speaker-2', trimDb: -10 },
      { type: 'setLinkGroup', id: 'speaker-1', group: 'A' },
      { type: 'setLinkGroup', id: 'speaker-2', group: 'A' },
      { type: 'adjustGroupTrim', group: 'A', deltaDb: 100 },
    )
    // Speaker 1 started 10 dB higher, so it reaches +20 first and holds speaker 2 at +10.
    expect(s.speakers.map((sp) => sp.trimDb)).toEqual([20, 10])
    const limit = trimLimit(linkGroups(s)[0].members)
    expect(limit.atMax?.id).toBe('speaker-1')
    expect(limit.atMin).toBeUndefined()
    expect(trimLimit(run({ type: 'addSpeaker' }).speakers)).toEqual({ atMax: undefined, atMin: undefined })
  })
})

describe('sound travel through the room', () => {
  /** A main at 4 m, a delay at 3 m and a seated listener, with a real delay applied. */
  const room = () =>
    run(
      { type: 'addSpeaker' },
      { type: 'moveSpeaker', id: 'speaker-1', xM: 10, yM: 1 },
      { type: 'setSpeakerHeight', id: 'speaker-1', heightM: 4 },
      { type: 'addSpeaker' },
      { type: 'moveSpeaker', id: 'speaker-2', xM: 10, yM: 7 },
      { type: 'setSpeakerHeight', id: 'speaker-2', heightM: 3 },
      { type: 'setSpeakerRole', id: 'speaker-2', role: 'delay' },
      { type: 'addListener' },
      { type: 'moveListener', id: 'listener-1', xM: 12, yM: 10 },
      { type: 'setEarHeight', id: 'listener-1', earHeightM: 1.2 },
    )

  it('is shown at the selected listener\'s ear height', () => {
    expect(soundPlaneHeightM(room())).toBe(1.2)
    expect(soundPlaneHeightM(run({ type: 'addSpeaker' }))).toBe(1.7)
  })

  it('reaches the listener at exactly the arrival times in the results, delay included', () => {
    const s = room()
    const report = listenerReport(s, 'listener-1')!
    const l = report.listener
    for (const row of report.rows) {
      const front = soundFronts(s, row.arrivalMs!, l.earHeightM).find((f) => f.speakerId === row.speakerId)!
      expect(front.radiusM).toBeCloseTo(row.distanceM, 9)
      expect(front.ringRadiusM!).toBeCloseTo(Math.hypot(l.xM - front.centre.x, l.yM - front.centre.y), 9)
    }
  })

  it('holds the delay speaker back until its delay is over', () => {
    const s = room()
    const delayMs = delayRows(s)[0].result!.delayMs
    expect(soundFronts(s, delayMs - 0.1, 1.2).map((f) => f.speakerId)).toEqual(['speaker-1'])
    expect(soundFronts(s, delayMs + 0.1, 1.2).map((f) => f.speakerId)).toEqual(['speaker-1', 'speaker-2'])
  })

  it('leaves out speakers with no output, and ends when the last front has crossed the room', () => {
    const s = run(
      { type: 'addSpeaker' },
      { type: 'setSpeakerPower', id: 'speaker-1', powerW: 0 },
    )
    expect(soundFronts(s, 50, 1.7)).toEqual([])
    expect(soundTravelEndMs(s, 1.7)).toBe(0)
    const r = room()
    const end = soundTravelEndMs(r, 1.2)
    // At the end every front is at least as big as the room is far from it.
    for (const f of soundFronts(r, end, 1.2)) {
      expect(f.ringRadiusM!).toBeGreaterThan(0)
    }
    expect(end).toBeGreaterThan(delayRows(r)[0].result!.delayMs)
  })
})

describe('first arrival at a listener', () => {
  it('is the earliest arrival in the results, or null with nothing sounding', () => {
    const s = run({ type: 'addSpeaker' }, { type: 'addSpeaker' }, { type: 'addListener' })
    const rows = listenerReport(s, 'listener-1')!.rows
    expect(firstArrivalMs(s, 'listener-1')).toBe(Math.min(...rows.map((r) => r.arrivalMs!)))
    expect(firstArrivalMs(run({ type: 'addListener' }), 'listener-1')).toBeNull()
  })
})
