/**
 * The room, the speaker library and the speakers placed in the room, as one
 * plain state object and a pure reducer. No React here, so it can be tested
 * on its own.
 */
import example from '../../data/speakers.example.json'
import { clampToRoom, distance, type RoomSize } from '../acoustics/geometry'
import { checkLibrary, type SpeakerModel } from '../speakers/library'

/** Smallest and largest room side we accept, in metres. */
export const MIN_ROOM_M = 1
export const MAX_ROOM_M = 200

/** Power we accept for a placed speaker, in watts. 0 W means "no output". */
export const MIN_POWER_W = 0
export const MAX_POWER_W = 20000

/** A speaker placed in the room. Height, aim and role come in later milestones. */
export interface PlacedSpeaker {
  id: string
  name: string
  /** Metres from the left wall. */
  xM: number
  /** Metres from the bottom wall. */
  yM: number
  /** Id of a SpeakerModel. May be missing from the library after an import. */
  modelId: string
  /** Amplifier power driving this speaker, in watts. */
  powerW: number
}

export interface RoomState {
  room: RoomSize
  /** The speaker models you can choose from. Never empty. */
  library: SpeakerModel[]
  /** Where the library came from, shown on screen. */
  librarySource: string
  /** The model new speakers are added with. */
  activeModelId: string
  speakers: PlacedSpeaker[]
  selectedId: string | null
  /** Used to make the next id and default name. Never reused. */
  nextNumber: number
}

export type RoomAction =
  | { type: 'setRoomSize'; widthM?: number; lengthM?: number }
  | { type: 'loadLibrary'; models: SpeakerModel[]; source: string }
  | { type: 'chooseModel'; id: string }
  | { type: 'addSpeaker' }
  | { type: 'moveSpeaker'; id: string; xM: number; yM: number }
  | { type: 'renameSpeaker'; id: string; name: string }
  | { type: 'setSpeakerModel'; id: string; modelId: string }
  | { type: 'setSpeakerPower'; id: string; powerW: number }
  | { type: 'removeSpeaker'; id: string }
  | { type: 'select'; id: string | null }

/** The made-up example speakers the app starts with. */
export const EXAMPLE_LIBRARY: SpeakerModel[] = checkLibrary(example).models

export const initialRoomState: RoomState = {
  room: { widthM: 20, lengthM: 12 },
  library: EXAMPLE_LIBRARY,
  librarySource: 'Example library (made-up figures)',
  activeModelId: EXAMPLE_LIBRARY[0].id,
  speakers: [],
  selectedId: null,
  nextNumber: 1,
}

/** True when n is a usable room side length in metres. */
export function isValidRoomSideM(n: number): boolean {
  return Number.isFinite(n) && n >= MIN_ROOM_M && n <= MAX_ROOM_M
}

/** True when n is a usable amplifier power in watts. */
export function isValidPowerW(n: number): boolean {
  return Number.isFinite(n) && n >= MIN_POWER_W && n <= MAX_POWER_W
}

/** The model a placed speaker uses, or undefined if it is not in the library. */
export function findModel(state: Pick<RoomState, 'library'>, modelId: string): SpeakerModel | undefined {
  return state.library.find((m) => m.id === modelId)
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

function updateSpeaker(state: RoomState, id: string, change: Partial<PlacedSpeaker>): RoomState {
  return {
    ...state,
    speakers: state.speakers.map((s) => (s.id === id ? { ...s, ...change } : s)),
  }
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
    case 'loadLibrary': {
      // A library with nothing usable in it never replaces the current one.
      if (action.models.length === 0) return state
      const keepActive = action.models.some((m) => m.id === state.activeModelId)
      return {
        ...state,
        library: action.models,
        librarySource: action.source,
        activeModelId: keepActive ? state.activeModelId : action.models[0].id,
      }
    }
    case 'chooseModel':
      if (!findModel(state, action.id)) return state
      return { ...state, activeModelId: action.id }
    case 'addSpeaker': {
      const n = state.nextNumber
      const model = findModel(state, state.activeModelId) ?? state.library[0]
      const speaker: PlacedSpeaker = {
        id: `speaker-${n}`,
        name: `Speaker ${n}`,
        ...freeSpot(state),
        modelId: model.id,
        powerW: model.powerContinuousW,
      }
      return {
        ...state,
        speakers: [...state.speakers, speaker],
        selectedId: speaker.id,
        nextNumber: n + 1,
      }
    }
    case 'moveSpeaker':
      return updateSpeaker(state, action.id, placeInside(action.xM, action.yM, state.room))
    case 'renameSpeaker':
      return updateSpeaker(state, action.id, { name: action.name })
    case 'setSpeakerModel':
      if (!findModel(state, action.modelId)) return state
      return updateSpeaker(state, action.id, { modelId: action.modelId })
    case 'setSpeakerPower':
      if (!isValidPowerW(action.powerW)) return state
      return updateSpeaker(state, action.id, { powerW: action.powerW })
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
