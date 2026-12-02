import { describe, expect, it } from 'vitest'
import type { SpeakerModel } from '../speakers/library'
import {
  EXAMPLE_LIBRARY,
  findModel,
  initialRoomState,
  isValidPowerW,
  isValidRoomSideM,
  MAX_TRIM_DB,
  MIN_TRIM_DB,
  groupMembers,
  roomReducer,
  type RoomAction,
  type RoomState,
} from './room'

function run(...actions: RoomAction[]): RoomState {
  return actions.reduce(roomReducer, initialRoomState)
}

describe('room size', () => {
  it('starts as a 20 m by 12 m room with no speakers', () => {
    expect(initialRoomState.room).toEqual({ widthM: 20, lengthM: 12 })
    expect(initialRoomState.speakers).toEqual([])
  })

  it('changes width and length', () => {
    const s = run({ type: 'setRoomSize', widthM: 30, lengthM: 40 })
    expect(s.room).toEqual({ widthM: 30, lengthM: 40 })
  })

  it('ignores a size that is zero, negative, too big or not a number', () => {
    for (const bad of [0, -5, 0.5, 201, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(run({ type: 'setRoomSize', widthM: bad }).room).toEqual(initialRoomState.room)
    }
    expect(isValidRoomSideM(1)).toBe(true)
    expect(isValidRoomSideM(200)).toBe(true)
  })

  it('pulls speakers inside when the room shrinks', () => {
    const s = run(
      { type: 'addSpeaker' },
      { type: 'moveSpeaker', id: 'speaker-1', xM: 18, yM: 11 },
      { type: 'setRoomSize', widthM: 10, lengthM: 8 },
    )
    expect(s.speakers[0]).toMatchObject({ xM: 10, yM: 8 })
  })
})

describe('adding speakers', () => {
  it('adds a numbered speaker at the centre of the room and selects it', () => {
    const s = run({ type: 'addSpeaker' })
    expect(s.speakers).toEqual([
      {
        id: 'speaker-1',
        name: 'Speaker 1',
        xM: 10,
        yM: 6,
        modelId: 'example-12-two-way',
        powerW: 300,
        heightM: 2.5,
        aimDeg: 0,
        role: 'main',
        delayListenerId: null,
        trimDb: 0,
        linkGroup: null,
      },
    ])
    expect(s.selectedId).toBe('speaker-1')
  })

  it('does not stack a new speaker on top of another one', () => {
    const s = run({ type: 'addSpeaker' }, { type: 'addSpeaker' }, { type: 'addSpeaker' })
    const xs = s.speakers.map((sp) => sp.xM)
    expect(new Set(xs).size).toBe(3)
  })

  it('never reuses a number after a speaker is removed', () => {
    const s = run(
      { type: 'addSpeaker' },
      { type: 'addSpeaker' },
      { type: 'removeSpeaker', id: 'speaker-2' },
      { type: 'addSpeaker' },
    )
    expect(s.speakers.map((sp) => sp.id)).toEqual(['speaker-1', 'speaker-3'])
  })
})

describe('moving speakers', () => {
  it('moves a speaker to a new position', () => {
    const s = run({ type: 'addSpeaker' }, { type: 'moveSpeaker', id: 'speaker-1', xM: 3, yM: 4 })
    expect(s.speakers[0]).toMatchObject({ xM: 3, yM: 4 })
  })

  it('cannot move a speaker outside the room', () => {
    const s = run({ type: 'addSpeaker' }, { type: 'moveSpeaker', id: 'speaker-1', xM: -2, yM: 50 })
    expect(s.speakers[0]).toMatchObject({ xM: 0, yM: 12 })
  })

  it('keeps positions to the nearest centimetre', () => {
    const s = run({ type: 'addSpeaker' }, { type: 'moveSpeaker', id: 'speaker-1', xM: 3.14159, yM: 2.71828 })
    expect(s.speakers[0]).toMatchObject({ xM: 3.14, yM: 2.72 })
  })
})

describe('renaming, removing and selecting', () => {
  it('renames a speaker', () => {
    const s = run({ type: 'addSpeaker' }, { type: 'renameSpeaker', id: 'speaker-1', name: 'Main L' })
    expect(s.speakers[0].name).toBe('Main L')
  })

  it('removes a speaker and clears the selection if it was selected', () => {
    const s = run({ type: 'addSpeaker' }, { type: 'removeSpeaker', id: 'speaker-1' })
    expect(s.speakers).toEqual([])
    expect(s.selectedId).toBeNull()
  })

  it('keeps the selection when a different speaker is removed', () => {
    const s = run(
      { type: 'addSpeaker' },
      { type: 'addSpeaker' },
      { type: 'select', id: 'speaker-1' },
      { type: 'removeSpeaker', id: 'speaker-2' },
    )
    expect(s.selectedId).toBe('speaker-1')
  })
})

describe('speaker library', () => {
  const custom: SpeakerModel = { ...EXAMPLE_LIBRARY[2], id: 'my-column', model: 'MY-C1', powerContinuousW: 80 }

  it('starts with the example library, with its first model chosen', () => {
    expect(initialRoomState.library.map((m) => m.model)).toEqual(['EX-12', 'EX-15', 'EX-C4'])
    expect(initialRoomState.activeModelId).toBe('example-12-two-way')
  })

  it('adds new speakers with the chosen model at its rated power', () => {
    const s = run({ type: 'chooseModel', id: 'example-column-fill' }, { type: 'addSpeaker' })
    expect(s.speakers[0]).toMatchObject({ modelId: 'example-column-fill', powerW: 60 })
  })

  it('ignores choosing a model that is not in the library', () => {
    expect(run({ type: 'chooseModel', id: 'nope' }).activeModelId).toBe('example-12-two-way')
  })

  it('replaces the library on import and chooses its first model', () => {
    const s = run({ type: 'loadLibrary', models: [custom], source: 'mine.json' })
    expect(s.library).toEqual([custom])
    expect(s.librarySource).toBe('mine.json')
    expect(s.activeModelId).toBe('my-column')
  })

  it('keeps the current library when an import has no usable speakers', () => {
    const s = run({ type: 'loadLibrary', models: [], source: 'empty.json' })
    expect(s.library).toBe(initialRoomState.library)
    expect(s.librarySource).toBe(initialRoomState.librarySource)
  })

  it('keeps placed speakers whose model is no longer in the library', () => {
    const s = run({ type: 'addSpeaker' }, { type: 'loadLibrary', models: [custom], source: 'mine.json' })
    expect(s.speakers[0].modelId).toBe('example-12-two-way')
    expect(findModel(s, s.speakers[0].modelId)).toBeUndefined()
  })
})

describe('each placed speaker has its own model and power', () => {
  it('changes one speaker\'s model without touching the others', () => {
    const s = run(
      { type: 'addSpeaker' },
      { type: 'addSpeaker' },
      { type: 'setSpeakerModel', id: 'speaker-2', modelId: 'example-15-two-way' },
    )
    expect(s.speakers.map((sp) => sp.modelId)).toEqual(['example-12-two-way', 'example-15-two-way'])
  })

  it('ignores a model id that is not in the library', () => {
    const s = run({ type: 'addSpeaker' }, { type: 'setSpeakerModel', id: 'speaker-1', modelId: 'nope' })
    expect(s.speakers[0].modelId).toBe('example-12-two-way')
  })

  it('sets power from 0 W (no output) up to 20000 W', () => {
    let s = run({ type: 'addSpeaker' }, { type: 'setSpeakerPower', id: 'speaker-1', powerW: 50 })
    expect(s.speakers[0].powerW).toBe(50)
    s = roomReducer(s, { type: 'setSpeakerPower', id: 'speaker-1', powerW: 0 })
    expect(s.speakers[0].powerW).toBe(0)
  })

  it('ignores a negative, too large or non-number power', () => {
    for (const bad of [-1, 20001, Number.NaN]) {
      const s = run({ type: 'addSpeaker' }, { type: 'setSpeakerPower', id: 'speaker-1', powerW: bad })
      expect(s.speakers[0].powerW).toBe(300)
    }
    expect(isValidPowerW(20000)).toBe(true)
  })

  it('allows power above the model rating (the screen warns instead)', () => {
    const s = run({ type: 'addSpeaker' }, { type: 'setSpeakerPower', id: 'speaker-1', powerW: 1000 })
    expect(s.speakers[0].powerW).toBe(1000)
  })
})

describe('speaker height', () => {
  it('starts at 2.5 m and can be changed', () => {
    let s = run({ type: 'addSpeaker' })
    expect(s.speakers[0].heightM).toBe(2.5)
    s = roomReducer(s, { type: 'setSpeakerHeight', id: 'speaker-1', heightM: 4 })
    expect(s.speakers[0].heightM).toBe(4)
  })

  it('ignores a negative or silly height', () => {
    for (const bad of [-1, 31, Number.NaN]) {
      const s = run({ type: 'addSpeaker' }, { type: 'setSpeakerHeight', id: 'speaker-1', heightM: bad })
      expect(s.speakers[0].heightM).toBe(2.5)
    }
  })
})

describe('listeners', () => {
  it('adds a lettered listener with 1.7 m ears, away from speakers, and selects it', () => {
    const s = run({ type: 'addSpeaker' }, { type: 'addListener' }, { type: 'addListener' })
    expect(s.listeners.map((l) => l.name)).toEqual(['Listener A', 'Listener B'])
    expect(s.listeners[0]).toMatchObject({ id: 'listener-1', earHeightM: 1.7 })
    expect(s.selectedId).toBe('listener-2')
    expect(s.listeners[0].xM === s.listeners[1].xM && s.listeners[0].yM === s.listeners[1].yM).toBe(false)
  })

  it('moves a listener but never outside the room', () => {
    const s = run({ type: 'addListener' }, { type: 'moveListener', id: 'listener-1', xM: 99, yM: -4 })
    expect(s.listeners[0]).toMatchObject({ xM: 20, yM: 0 })
  })

  it('renames a listener and sets its ear height', () => {
    const s = run(
      { type: 'addListener' },
      { type: 'renameListener', id: 'listener-1', name: 'Back row' },
      { type: 'setEarHeight', id: 'listener-1', earHeightM: 1.2 },
    )
    expect(s.listeners[0]).toMatchObject({ name: 'Back row', earHeightM: 1.2 })
  })

  it('ignores a silly ear height', () => {
    const s = run({ type: 'addListener' }, { type: 'setEarHeight', id: 'listener-1', earHeightM: -2 })
    expect(s.listeners[0].earHeightM).toBe(1.7)
  })

  it('pulls listeners inside when the room shrinks', () => {
    const s = run(
      { type: 'addListener' },
      { type: 'moveListener', id: 'listener-1', xM: 19, yM: 11 },
      { type: 'setRoomSize', widthM: 10, lengthM: 5 },
    )
    expect(s.listeners[0]).toMatchObject({ xM: 10, yM: 5 })
  })

  it('removes a listener and clears the selection', () => {
    const s = run({ type: 'addListener' }, { type: 'removeListener', id: 'listener-1' })
    expect(s.listeners).toEqual([])
    expect(s.selectedId).toBeNull()
  })
})

describe('active listener (whose levels are shown)', () => {
  it('is the listener just added', () => {
    expect(run({ type: 'addListener' }).activeListenerId).toBe('listener-1')
  })

  it('stays the same when a speaker is selected, so levels stay on screen', () => {
    const s = run({ type: 'addListener' }, { type: 'addSpeaker' }, { type: 'select', id: 'speaker-1' })
    expect(s.selectedId).toBe('speaker-1')
    expect(s.activeListenerId).toBe('listener-1')
  })

  it('changes when another listener is selected', () => {
    const s = run({ type: 'addListener' }, { type: 'addListener' }, { type: 'select', id: 'listener-1' })
    expect(s.activeListenerId).toBe('listener-1')
  })

  it('clears when that listener is removed', () => {
    const s = run({ type: 'addListener' }, { type: 'addSpeaker' }, { type: 'removeListener', id: 'listener-1' })
    expect(s.activeListenerId).toBeNull()
  })
})

describe('roles, temperature and offset', () => {
  it('adds speakers as mains, and lets you make one a delay', () => {
    let s = run({ type: 'addSpeaker' })
    expect(s.speakers[0]).toMatchObject({ role: 'main', delayListenerId: null })
    s = roomReducer(s, { type: 'setSpeakerRole', id: 'speaker-1', role: 'delay' })
    expect(s.speakers[0].role).toBe('delay')
  })

  it('starts at 20 °C with a 15 ms offset', () => {
    expect(initialRoomState.temperatureC).toBe(20)
    expect(initialRoomState.offsetMs).toBe(15)
  })

  it('ignores a silly temperature or offset', () => {
    expect(run({ type: 'setTemperature', temperatureC: 99 }).temperatureC).toBe(20)
    expect(run({ type: 'setTemperature', temperatureC: 35 }).temperatureC).toBe(35)
    expect(run({ type: 'setOffset', offsetMs: -5 }).offsetMs).toBe(15)
    expect(run({ type: 'setOffset', offsetMs: 51 }).offsetMs).toBe(15)
    expect(run({ type: 'setOffset', offsetMs: 0 }).offsetMs).toBe(0)
  })

  it('aligns a delay speaker to a chosen listener, and not to one that does not exist', () => {
    let s = run({ type: 'addSpeaker' }, { type: 'addListener' })
    s = roomReducer(s, { type: 'setDelayListener', id: 'speaker-1', listenerId: 'listener-1' })
    expect(s.speakers[0].delayListenerId).toBe('listener-1')
    s = roomReducer(s, { type: 'setDelayListener', id: 'speaker-1', listenerId: 'listener-9' })
    expect(s.speakers[0].delayListenerId).toBe('listener-1')
  })

  it('goes back to the nearest listener when the chosen one is removed', () => {
    const s = run(
      { type: 'addSpeaker' },
      { type: 'addListener' },
      { type: 'setDelayListener', id: 'speaker-1', listenerId: 'listener-1' },
      { type: 'removeListener', id: 'listener-1' },
    )
    expect(s.speakers[0].delayListenerId).toBeNull()
  })
})

describe('aim, ceiling, absorption and reverb', () => {
  it('starts with a 5 m ceiling, 0.2 absorption and reverb on', () => {
    expect(initialRoomState).toMatchObject({ ceilingM: 5, absorption: 0.2, reverbOn: true })
  })

  it('keeps aim between 0 and 360 degrees', () => {
    const s = run({ type: 'addSpeaker' }, { type: 'setSpeakerAim', id: 'speaker-1', aimDeg: -90 })
    expect(s.speakers[0].aimDeg).toBe(270)
    expect(roomReducer(s, { type: 'setSpeakerAim', id: 'speaker-1', aimDeg: 450 }).speakers[0].aimDeg).toBe(90)
  })

  it('aims a speaker at a listener', () => {
    const s = run(
      { type: 'addSpeaker' },
      { type: 'moveSpeaker', id: 'speaker-1', xM: 2, yM: 2 },
      { type: 'addListener' },
      { type: 'moveListener', id: 'listener-1', xM: 2, yM: 10 },
      { type: 'setSpeakerAim', id: 'speaker-1', aimDeg: 200 },
      { type: 'aimAtListener', id: 'speaker-1', listenerId: 'listener-1' },
    )
    expect(s.speakers[0].aimDeg).toBe(0)
  })

  it('ignores a silly ceiling or absorption', () => {
    expect(run({ type: 'setCeiling', ceilingM: 0 }).ceilingM).toBe(5)
    expect(run({ type: 'setAbsorption', absorption: 1 }).absorption).toBe(0.2)
    expect(run({ type: 'setAbsorption', absorption: 0 }).absorption).toBe(0.2)
    expect(run({ type: 'setAbsorption', absorption: 0.5 }).absorption).toBe(0.5)
  })

  it('switches reverb off and on', () => {
    expect(run({ type: 'setReverb', on: false }).reverbOn).toBe(false)
  })
})

describe('level trim and link groups', () => {
  /** Three speakers: 1 and 2 main, 3 delay. */
  const three = (...more: RoomAction[]) =>
    run(
      { type: 'addSpeaker' },
      { type: 'addSpeaker' },
      { type: 'addSpeaker' },
      { type: 'setSpeakerRole', id: 'speaker-3', role: 'delay' },
      ...more,
    )
  const trims = (s: RoomState) => s.speakers.map((sp) => sp.trimDb)

  it('starts every speaker at 0 dB trim and unlinked', () => {
    expect(three().speakers.every((sp) => sp.trimDb === 0 && sp.linkGroup === null)).toBe(true)
  })

  it('sets one unlinked speaker without touching the others', () => {
    expect(trims(three({ type: 'setTrim', id: 'speaker-2', trimDb: -4.5 }))).toEqual([0, -4.5, 0])
  })

  it('keeps the trim to 0.1 dB and refuses values out of range', () => {
    expect(trims(three({ type: 'setTrim', id: 'speaker-1', trimDb: 1.234 }))).toEqual([1.2, 0, 0])
    expect(trims(three({ type: 'setTrim', id: 'speaker-1', trimDb: MAX_TRIM_DB + 1 }))).toEqual([0, 0, 0])
    expect(trims(three({ type: 'setTrim', id: 'speaker-1', trimDb: Number.NaN }))).toEqual([0, 0, 0])
  })

  it('links a main and a delay speaker so they move by the same dB', () => {
    const s = three(
      { type: 'setLinkGroup', id: 'speaker-1', group: 'A' },
      { type: 'setLinkGroup', id: 'speaker-3', group: 'A' },
      { type: 'setTrim', id: 'speaker-1', trimDb: -3 },
    )
    expect(trims(s)).toEqual([-3, 0, -3])
    expect(groupMembers(s, 'A').map((sp) => sp.role)).toEqual(['main', 'delay'])
  })

  it('keeps the gap between linked speakers that started at different trims', () => {
    const s = three(
      { type: 'setTrim', id: 'speaker-3', trimDb: -6 },
      { type: 'setLinkGroup', id: 'speaker-1', group: 'B' },
      { type: 'setLinkGroup', id: 'speaker-3', group: 'B' },
      { type: 'adjustTrim', id: 'speaker-3', deltaDb: 2 },
    )
    expect(trims(s)).toEqual([2, 0, -4])
  })

  it('moves a whole group from the group control and leaves other groups alone', () => {
    const s = three(
      { type: 'setLinkGroup', id: 'speaker-1', group: 'A' },
      { type: 'setLinkGroup', id: 'speaker-2', group: 'A' },
      { type: 'setLinkGroup', id: 'speaker-3', group: 'C' },
      { type: 'adjustGroupTrim', group: 'A', deltaDb: -1 },
      { type: 'adjustGroupTrim', group: 'A', deltaDb: -1 },
    )
    expect(trims(s)).toEqual([-2, -2, 0])
  })

  it('stops the whole group at the limit so the members do not drift apart', () => {
    const s = three(
      { type: 'setTrim', id: 'speaker-1', trimDb: MAX_TRIM_DB - 2 },
      { type: 'setLinkGroup', id: 'speaker-1', group: 'A' },
      { type: 'setLinkGroup', id: 'speaker-2', group: 'A' },
      { type: 'adjustTrim', id: 'speaker-2', deltaDb: 5 },
    )
    expect(trims(s)).toEqual([MAX_TRIM_DB, 2, 0])
    const low = three(
      { type: 'setTrim', id: 'speaker-1', trimDb: MIN_TRIM_DB + 1 },
      { type: 'setLinkGroup', id: 'speaker-1', group: 'A' },
      { type: 'setLinkGroup', id: 'speaker-2', group: 'A' },
      { type: 'adjustGroupTrim', group: 'A', deltaDb: -10 },
    )
    expect(trims(low)).toEqual([MIN_TRIM_DB, -1, 0])
  })

  it('unlinking stops a speaker following its old group', () => {
    const s = three(
      { type: 'setLinkGroup', id: 'speaker-1', group: 'A' },
      { type: 'setLinkGroup', id: 'speaker-2', group: 'A' },
      { type: 'setLinkGroup', id: 'speaker-2', group: null },
      { type: 'adjustTrim', id: 'speaker-1', deltaDb: 3 },
    )
    expect(trims(s)).toEqual([3, 0, 0])
  })

  it('ignores a link group that is not A to F', () => {
    const s = three({ type: 'setLinkGroup', id: 'speaker-1', group: 'Z' as never })
    expect(s.speakers[0].linkGroup).toBeNull()
  })
})
