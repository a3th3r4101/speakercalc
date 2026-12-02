/**
 * The room, the speaker library and the speakers placed in the room, as one
 * plain state object and a pure reducer. No React here, so it can be tested
 * on its own.
 */
import example from '../../data/speakers.example.json'
import { bearingDeg } from '../acoustics/coverage'
import { clampToRoom, distance, type RoomSize } from '../acoustics/geometry'
import { checkLibrary, type SpeakerModel } from '../speakers/library'

/** Smallest and largest room side we accept, in metres. */
export const MIN_ROOM_M = 1
export const MAX_ROOM_M = 200

/** Power we accept for a placed speaker, in watts. 0 W means "no output". */
export const MIN_POWER_W = 0
export const MAX_POWER_W = 20000

/** Heights we accept for speakers and ears, in metres above the floor. */
export const MIN_HEIGHT_M = 0
export const MAX_HEIGHT_M = 30
export const DEFAULT_SPEAKER_HEIGHT_M = 2.5
/** Standing ear height. (CLAUDE.md rule 3) */
export const DEFAULT_EAR_HEIGHT_M = 1.7

/** Air temperature we accept, °C. */
export const MIN_TEMPERATURE_C = -30
export const MAX_TEMPERATURE_C = 55
/** Precedence offset we accept, ms. */
export const MIN_OFFSET_MS = 0
export const MAX_OFFSET_MS = 50

/** Ceiling height we accept, m. Used for the room volume in the reverb sum. */
export const MIN_CEILING_M = 1
export const MAX_CEILING_M = 50
/** Average absorption we accept: more than 0 (no reverb would be infinite) and less than 1. */
export const MIN_ABSORPTION = 0.01
export const MAX_ABSORPTION = 0.99

/** Level trim we accept per speaker, dB. 0 dB means no change. */
export const MIN_TRIM_DB = -40
export const MAX_TRIM_DB = 20

/** Link groups. Speakers in the same group have their trims moved together. */
export const LINK_GROUPS = ['A', 'B', 'C', 'D', 'E', 'F'] as const
export type LinkGroup = (typeof LINK_GROUPS)[number]

export type SpeakerRole = 'main' | 'delay'

/** A speaker placed in the room. */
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
  /** Metres above the floor. */
  heightM: number
  /** Compass direction the speaker points, 0 to 360°: 0° toward +y, 90° toward +x. (Rule 4) */
  aimDeg: number
  /** Main speakers play with no delay; delay speakers are held back. (Rule 7) */
  role: SpeakerRole
  /**
   * For a delay speaker: the listener its delay is worked out at. null means
   * the listener nearest to the speaker.
   */
  delayListenerId: string | null
  /** Level trim in dB, added to this speaker's level. Kept to 0.1 dB. */
  trimDb: number
  /** Link group, or null when the speaker is not linked. Main and delay speakers can share one. */
  linkGroup: LinkGroup | null
}

/** A listener position in the room. */
export interface Listener {
  id: string
  name: string
  xM: number
  yM: number
  /** Ear height in metres above the floor. */
  earHeightM: number
}

export interface RoomState {
  room: RoomSize
  /** Ceiling height, m. */
  ceilingM: number
  /** Average absorption of the room's surfaces, 0.01 to 0.99. (Rule 6) */
  absorption: number
  /** Whether the reverberant level is added to every speaker's level. (Rule 6) */
  reverbOn: boolean
  /** Air temperature, °C. Sets the speed of sound. (Rule 1) */
  temperatureC: number
  /** Precedence offset added to every delay, ms. (Rule 7) */
  offsetMs: number
  /** The speaker models you can choose from. Never empty. */
  library: SpeakerModel[]
  /** Where the library came from, shown on screen. */
  librarySource: string
  /** The model new speakers are added with. */
  activeModelId: string
  speakers: PlacedSpeaker[]
  listeners: Listener[]
  /** Id of the selected speaker or listener (ids start "speaker-" or "listener-"). */
  selectedId: string | null
  /**
   * The listener whose levels are shown. It stays set while a speaker is
   * selected, so you can change a speaker and watch the level change.
   */
  activeListenerId: string | null
  /** Used to make the next speaker id and default name. Never reused. */
  nextNumber: number
  /** Same, for listeners. */
  nextListenerNumber: number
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
  | { type: 'setSpeakerHeight'; id: string; heightM: number }
  | { type: 'setSpeakerRole'; id: string; role: SpeakerRole }
  | { type: 'setSpeakerAim'; id: string; aimDeg: number }
  | { type: 'aimAtListener'; id: string; listenerId: string }
  | { type: 'setCeiling'; ceilingM: number }
  | { type: 'setAbsorption'; absorption: number }
  | { type: 'setReverb'; on: boolean }
  | { type: 'setDelayListener'; id: string; listenerId: string | null }
  /** Set one speaker's trim. Linked speakers move by the same number of dB. */
  | { type: 'setTrim'; id: string; trimDb: number }
  /** Nudge one speaker's trim up or down. Linked speakers move with it. */
  | { type: 'adjustTrim'; id: string; deltaDb: number }
  /** Nudge every speaker in a link group. */
  | { type: 'adjustGroupTrim'; group: LinkGroup; deltaDb: number }
  | { type: 'setLinkGroup'; id: string; group: LinkGroup | null }
  | { type: 'setTemperature'; temperatureC: number }
  | { type: 'setOffset'; offsetMs: number }
  | { type: 'removeSpeaker'; id: string }
  | { type: 'addListener' }
  | { type: 'moveListener'; id: string; xM: number; yM: number }
  | { type: 'renameListener'; id: string; name: string }
  | { type: 'setEarHeight'; id: string; earHeightM: number }
  | { type: 'removeListener'; id: string }
  | { type: 'select'; id: string | null }

/** The made-up example speakers the app starts with. */
export const EXAMPLE_LIBRARY: SpeakerModel[] = checkLibrary(example).models

export const initialRoomState: RoomState = {
  room: { widthM: 20, lengthM: 12 },
  ceilingM: 5,
  absorption: 0.2,
  reverbOn: true,
  temperatureC: 20,
  offsetMs: 15,
  library: EXAMPLE_LIBRARY,
  librarySource: 'Example library (made-up figures)',
  activeModelId: EXAMPLE_LIBRARY[0].id,
  speakers: [],
  listeners: [],
  selectedId: null,
  activeListenerId: null,
  nextNumber: 1,
  nextListenerNumber: 1,
}

/** True when n is a usable room side length in metres. */
export function isValidRoomSideM(n: number): boolean {
  return Number.isFinite(n) && n >= MIN_ROOM_M && n <= MAX_ROOM_M
}

/** True when n is a usable amplifier power in watts. */
export function isValidPowerW(n: number): boolean {
  return Number.isFinite(n) && n >= MIN_POWER_W && n <= MAX_POWER_W
}

/** True when n is a usable ceiling height in metres. */
export function isValidCeilingM(n: number): boolean {
  return Number.isFinite(n) && n >= MIN_CEILING_M && n <= MAX_CEILING_M
}

/** True when n is a usable average absorption coefficient. */
export function isValidAbsorption(n: number): boolean {
  return Number.isFinite(n) && n >= MIN_ABSORPTION && n <= MAX_ABSORPTION
}

/** An angle in degrees turned into 0 (inclusive) to 360 (exclusive). */
export function normaliseDeg(deg: number): number {
  return ((deg % 360) + 360) % 360
}

/** True when n is a usable air temperature in °C. */
export function isValidTemperatureC(n: number): boolean {
  return Number.isFinite(n) && n >= MIN_TEMPERATURE_C && n <= MAX_TEMPERATURE_C
}

/** True when n is a usable precedence offset in ms. */
export function isValidOffsetMs(n: number): boolean {
  return Number.isFinite(n) && n >= MIN_OFFSET_MS && n <= MAX_OFFSET_MS
}

/** True when n is a usable level trim in dB. */
export function isValidTrimDb(n: number): boolean {
  return Number.isFinite(n) && n >= MIN_TRIM_DB && n <= MAX_TRIM_DB
}

/** True when the value is one of the link group letters. */
export function isLinkGroup(g: unknown): g is LinkGroup {
  return typeof g === 'string' && (LINK_GROUPS as readonly string[]).includes(g)
}

/** The speakers in a link group, in the order they were placed. */
export function groupMembers(state: Pick<RoomState, 'speakers'>, group: LinkGroup): PlacedSpeaker[] {
  return state.speakers.filter((s) => s.linkGroup === group)
}

/** True when n is a usable speaker or ear height in metres. */
export function isValidHeightM(n: number): boolean {
  return Number.isFinite(n) && n >= MIN_HEIGHT_M && n <= MAX_HEIGHT_M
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

/**
 * Start at (fx × width, fy × length) and step 1 m right until nothing else
 * (speaker or listener) is within 0.5 m.
 */
function freeSpot(state: RoomState, fx: number, fy: number): { xM: number; yM: number } {
  const { widthM, lengthM } = state.room
  const others = [...state.speakers, ...state.listeners]
  for (let step = 0; step < 50; step++) {
    const spot = placeInside(widthM * fx + step, lengthM * fy, state.room)
    const taken = others.some((o) => distance({ x: o.xM, y: o.yM }, { x: spot.xM, y: spot.yM }) < 0.5)
    if (!taken) return spot
  }
  return placeInside(widthM * fx, lengthM * fy, state.room)
}

function updateListener(state: RoomState, id: string, change: Partial<Listener>): RoomState {
  return {
    ...state,
    listeners: state.listeners.map((l) => (l.id === id ? { ...l, ...change } : l)),
  }
}

/** Trims are kept to 0.1 dB. */
function toTenth(n: number): number {
  return Math.round(n * 10) / 10
}

/**
 * Move the trim of every speaker in ids by the same delta. The delta is
 * limited so that no speaker goes past MIN_TRIM_DB or MAX_TRIM_DB: a group
 * stops together at the limit instead of drifting apart.
 */
function shiftTrims(state: RoomState, ids: ReadonlySet<string>, deltaDb: number): RoomState {
  const moving = state.speakers.filter((s) => ids.has(s.id))
  if (moving.length === 0 || !Number.isFinite(deltaDb)) return state
  const lowest = Math.min(...moving.map((s) => s.trimDb))
  const highest = Math.max(...moving.map((s) => s.trimDb))
  const delta = Math.min(Math.max(deltaDb, MIN_TRIM_DB - lowest), MAX_TRIM_DB - highest)
  if (delta === 0) return state
  return {
    ...state,
    speakers: state.speakers.map((s) => (ids.has(s.id) ? { ...s, trimDb: toTenth(s.trimDb + delta) } : s)),
  }
}

/** The ids that move when this speaker's trim changes: its whole link group, or just itself. */
function linkedIds(state: RoomState, id: string): Set<string> {
  const speaker = state.speakers.find((s) => s.id === id)
  if (!speaker) return new Set()
  if (speaker.linkGroup === null) return new Set([id])
  return new Set(groupMembers(state, speaker.linkGroup).map((s) => s.id))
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
      const listeners = state.listeners.map((l) => ({ ...l, ...placeInside(l.xM, l.yM, room) }))
      return { ...state, room, speakers, listeners }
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
        ...freeSpot(state, 0.5, 0.5),
        modelId: model.id,
        powerW: model.powerContinuousW,
        heightM: DEFAULT_SPEAKER_HEIGHT_M,
        aimDeg: 0,
        role: 'main',
        delayListenerId: null,
        trimDb: 0,
        linkGroup: null,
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
    case 'setSpeakerHeight':
      if (!isValidHeightM(action.heightM)) return state
      return updateSpeaker(state, action.id, { heightM: action.heightM })
    case 'setSpeakerAim':
      if (!Number.isFinite(action.aimDeg)) return state
      return updateSpeaker(state, action.id, { aimDeg: normaliseDeg(action.aimDeg) })
    case 'aimAtListener': {
      const speaker = state.speakers.find((s) => s.id === action.id)
      const listener = state.listeners.find((l) => l.id === action.listenerId)
      if (!speaker || !listener) return state
      if (speaker.xM === listener.xM && speaker.yM === listener.yM) return state
      const aim = bearingDeg({ x: speaker.xM, y: speaker.yM }, { x: listener.xM, y: listener.yM })
      return updateSpeaker(state, action.id, { aimDeg: Math.round(aim * 10) / 10 })
    }
    case 'setCeiling':
      if (!isValidCeilingM(action.ceilingM)) return state
      return { ...state, ceilingM: action.ceilingM }
    case 'setAbsorption':
      if (!isValidAbsorption(action.absorption)) return state
      return { ...state, absorption: action.absorption }
    case 'setReverb':
      return { ...state, reverbOn: action.on }
    case 'setSpeakerRole':
      return updateSpeaker(state, action.id, { role: action.role })
    case 'setDelayListener':
      if (action.listenerId !== null && !state.listeners.some((l) => l.id === action.listenerId)) return state
      return updateSpeaker(state, action.id, { delayListenerId: action.listenerId })
    case 'setTrim': {
      const speaker = state.speakers.find((s) => s.id === action.id)
      if (!speaker || !isValidTrimDb(action.trimDb)) return state
      return shiftTrims(state, linkedIds(state, action.id), toTenth(action.trimDb) - speaker.trimDb)
    }
    case 'adjustTrim':
      return shiftTrims(state, linkedIds(state, action.id), action.deltaDb)
    case 'adjustGroupTrim':
      if (!isLinkGroup(action.group)) return state
      return shiftTrims(state, new Set(groupMembers(state, action.group).map((s) => s.id)), action.deltaDb)
    case 'setLinkGroup':
      if (action.group !== null && !isLinkGroup(action.group)) return state
      return updateSpeaker(state, action.id, { linkGroup: action.group })
    case 'setTemperature':
      if (!isValidTemperatureC(action.temperatureC)) return state
      return { ...state, temperatureC: action.temperatureC }
    case 'setOffset':
      if (!isValidOffsetMs(action.offsetMs)) return state
      return { ...state, offsetMs: action.offsetMs }
    case 'addListener': {
      const n = state.nextListenerNumber
      const listener: Listener = {
        id: `listener-${n}`,
        name: `Listener ${String.fromCharCode(64 + ((n - 1) % 26) + 1)}${n > 26 ? Math.ceil(n / 26) : ''}`,
        ...freeSpot(state, 0.5, 0.25),
        earHeightM: DEFAULT_EAR_HEIGHT_M,
      }
      return {
        ...state,
        listeners: [...state.listeners, listener],
        selectedId: listener.id,
        activeListenerId: listener.id,
        nextListenerNumber: n + 1,
      }
    }
    case 'moveListener':
      return updateListener(state, action.id, placeInside(action.xM, action.yM, state.room))
    case 'renameListener':
      return updateListener(state, action.id, { name: action.name })
    case 'setEarHeight':
      if (!isValidHeightM(action.earHeightM)) return state
      return updateListener(state, action.id, { earHeightM: action.earHeightM })
    case 'removeListener':
      return {
        ...state,
        listeners: state.listeners.filter((l) => l.id !== action.id),
        // Delay speakers aligned to this listener go back to "nearest listener".
        speakers: state.speakers.map((s) =>
          s.delayListenerId === action.id ? { ...s, delayListenerId: null } : s,
        ),
        selectedId: state.selectedId === action.id ? null : state.selectedId,
        activeListenerId: state.activeListenerId === action.id ? null : state.activeListenerId,
      }
    case 'removeSpeaker':
      return {
        ...state,
        speakers: state.speakers.filter((s) => s.id !== action.id),
        selectedId: state.selectedId === action.id ? null : state.selectedId,
      }
    case 'select': {
      const isListener = state.listeners.some((l) => l.id === action.id)
      return {
        ...state,
        selectedId: action.id,
        activeListenerId: isListener ? action.id : state.activeListenerId,
      }
    }
  }
}
