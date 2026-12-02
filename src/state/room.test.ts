import { describe, expect, it } from 'vitest'
import { initialRoomState, isValidRoomSideM, roomReducer, type RoomAction, type RoomState } from './room'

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
    expect(s.speakers).toEqual([{ id: 'speaker-1', name: 'Speaker 1', xM: 10, yM: 6 }])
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
