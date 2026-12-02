/**
 * The room and the speakers placed in it, as one plain state object and a
 * pure reducer. No React here, so it can be tested on its own.
 */
import { clampToRoom, distance, type RoomSize } from '../acoustics/geometry'

/** Smallest and largest room side we accept, in metres. */
export const MIN_ROOM_M = 1
export const MAX_ROOM_M = 200

/** A speaker placed in the room. Model, power, height, aim and role come in later milestones. */
export interface PlacedSpeaker {
  id: string
  name: string
  /** Metres from the left wall. */
  xM: number
  /** Metres from the bottom wall. */
  yM: number
}

export interface RoomState {
  room: RoomSize
  speakers: PlacedSpeaker[]
  selectedId: string | null
  /** Used to make the next id and default name. Never reused. */
  nextNumber: number
}

export type RoomAction =
  | { type: 'setRoomSize'; widthM?: number; lengthM?: number }
  | { type: 'addSpeaker' }
  | { type: 'moveSpeaker'; id: string; xM: number; yM: number }
  | { type: 'renameSpeaker'; id: string; name: string }
  | { type: 'removeSpeaker'; id: string }
  | { type: 'select'; id: string | null }

export const initialRoomState: RoomState = {
  room: { widthM: 20, lengthM: 12 },
  speakers: [],
  selectedId: null,
  nextNumber: 1,
}

/** True when n is a usable room side length in metres. */
export function isValidRoomSideM(n: number): boolean {
  return Number.isFinite(n) && n >= MIN_ROOM_M && n <= MAX_ROOM_M
}

/** Positions are kept to the nearest centimetre. */
function toCm(n: number): number {
  return Math.round(n * 100) / 100
}

function placeInside(xM: number, yM: number, room: RoomSize): { xM: number; yM: number } {
  const p = clampToRoom({ x: xM, y: yM }, room)
  return { xM: toCm(p.x), yM: toCm(p.y) }
}

/** Room centre, stepped 1 m right until no other speaker is within 0.5 m. */
function freeSpot(state: RoomState): { xM: number; yM: number } {
  const { widthM, lengthM } = state.room
  for (let step = 0; step < 50; step++) {
    const spot = placeInside(widthM / 2 + step, lengthM / 2, state.room)
    const taken = state.speakers.some(
      (s) => distance({ x: s.xM, y: s.yM }, { x: spot.xM, y: spot.yM }) < 0.5,
    )
    if (!taken) return spot
  }
  return placeInside(widthM / 2, lengthM / 2, state.room)
}

export function roomReducer(state: RoomState, action: RoomAction): RoomState {
  switch (action.type) {
    case 'setRoomSize': {
      const widthM = action.widthM ?? state.room.widthM
      const lengthM = action.lengthM ?? state.room.lengthM
      if (!isValidRoomSideM(widthM) || !isValidRoomSideM(lengthM)) return state
      const room = { widthM, lengthM }
      const speakers = state.speakers.map((s) => ({ ...s, ...placeInside(s.xM, s.yM, room) }))
      return { ...state, room, speakers }
    }
    case 'addSpeaker': {
      const n = state.nextNumber
      const speaker: PlacedSpeaker = { id: `speaker-${n}`, name: `Speaker ${n}`, ...freeSpot(state) }
      return {
        ...state,
        speakers: [...state.speakers, speaker],
        selectedId: speaker.id,
        nextNumber: n + 1,
      }
    }
    case 'moveSpeaker':
      return {
        ...state,
        speakers: state.speakers.map((s) =>
          s.id === action.id ? { ...s, ...placeInside(action.xM, action.yM, state.room) } : s,
        ),
      }
    case 'renameSpeaker':
      return {
        ...state,
        speakers: state.speakers.map((s) => (s.id === action.id ? { ...s, name: action.name } : s)),
      }
    case 'removeSpeaker':
      return {
        ...state,
        speakers: state.speakers.filter((s) => s.id !== action.id),
        selectedId: state.selectedId === action.id ? null : state.selectedId,
      }
    case 'select':
      return { ...state, selectedId: action.id }
  }
}
