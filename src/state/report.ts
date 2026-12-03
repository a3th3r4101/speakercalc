/**
 * Turns the room state into the numbers the screen shows. Pure: the
 * formulas themselves live in src/acoustics, this only connects state to them.
 */
import { MIN_DISTANCE_M, combineLevelsDb, speedOfSoundMps, travelTimeMs } from '../acoustics/acoustics'
import { arrivalTimeMs, delayForSpeaker, hearingChecks, type Arrival, type DelayResult } from '../acoustics/delays'
import { distance3d, type Point3 } from '../acoustics/geometry'
import { levelGrid, type LevelGrid } from '../acoustics/heatmap'
import { HEARING_WARNING_DB, effectivePowerW, listenerLevels, type LevelOptions, type SoundSource } from '../acoustics/levels'
import { roomConstantM2, roomSurfaceM2, roomVolumeM3, rt60S, type RoomBox } from '../acoustics/reverb'
import { frontRadiusM, frontReferenceDb, ringRadiusM, ringSegments, type RingSegment } from '../acoustics/wavefront'
import type { SpeakerModel } from '../speakers/library'
import {
  DEFAULT_EAR_HEIGHT_M,
  LINK_GROUPS,
  MAX_TRIM_DB,
  MIN_TRIM_DB,
  findModel,
  groupMembers,
  type LinkGroup,
  type Listener,
  type PlacedSpeaker,
  type RoomState,
  type SpeakerRole,
} from './room'

function speakerPoint(s: PlacedSpeaker): Point3 {
  return { x: s.xM, y: s.yM, z: s.heightM }
}

function earPoint(l: Listener): Point3 {
  return { x: l.xM, y: l.yM, z: l.earHeightM }
}

/** A main speaker can be aligned to only if it makes sound: it has a model and power. */
function soundingMains(state: RoomState): PlacedSpeaker[] {
  return state.speakers.filter((s) => s.role === 'main' && s.powerW > 0 && findModel(state, s.modelId))
}

// ---------------------------------------------------------------- delays

export interface DelayRow {
  speakerId: string
  name: string
  /** The listener the delay is worked out at, or null if there are no listeners. */
  listener: Listener | null
  /** True when the listener was picked automatically (nearest to the speaker). */
  listenerIsAuto: boolean
  /** The main speaker nearest that listener, or null if there is none. */
  main: PlacedSpeaker | null
  mainDistanceM: number | null
  delayDistanceM: number | null
  speedMps: number
  /** null when there is no listener or no main speaker to align to. */
  result: DelayResult | null
}

export function delayRows(state: RoomState): DelayRow[] {
  const mains = soundingMains(state)
  const speedMps = speedOfSoundMps(state.temperatureC)

  return state.speakers
    .filter((s) => s.role === 'delay')
    .map((s) => {
      const chosen = s.delayListenerId ? state.listeners.find((l) => l.id === s.delayListenerId) : undefined
      const nearest = [...state.listeners].sort(
        (a, b) => distance3d(speakerPoint(s), earPoint(a)) - distance3d(speakerPoint(s), earPoint(b)),
      )[0]
      const listener = chosen ?? nearest ?? null
      const base = { speakerId: s.id, name: s.name, listener, listenerIsAuto: !chosen, speedMps }
      if (!listener || mains.length === 0) {
        return { ...base, main: null, mainDistanceM: null, delayDistanceM: null, result: null }
      }
      const ear = earPoint(listener)
      // Rule 7: with several mains, use the one nearest this listener.
      const main = [...mains].sort(
        (a, b) => distance3d(speakerPoint(a), ear) - distance3d(speakerPoint(b), ear),
      )[0]
      const mainDistanceM = distance3d(speakerPoint(main), ear)
      const delayDistanceM = distance3d(speakerPoint(s), ear)
      return {
        ...base,
        main,
        mainDistanceM,
        delayDistanceM,
        result: delayForSpeaker(mainDistanceM, delayDistanceM, state.temperatureC, state.offsetMs),
      }
    })
}

/** The delay each speaker plays with: 0 for mains, and for delays that cannot be worked out. */
export function appliedDelaysMs(state: RoomState): Map<string, number> {
  const delays = new Map(state.speakers.map((s) => [s.id, 0]))
  for (const row of delayRows(state)) delays.set(row.speakerId, row.result?.delayMs ?? 0)
  return delays
}

/** Ids of delay speakers whose delay cannot be worked out (no listener or no main). */
export function unsetDelayIds(state: RoomState): Set<string> {
  return new Set(delayRows(state).filter((r) => r.result === null).map((r) => r.speakerId))
}

// ---------------------------------------------------------------- power and trim

/** The power a speaker is really driven with: its amplifier power with the trim applied. */
export function speakerEffectivePowerW(s: Pick<PlacedSpeaker, 'powerW' | 'trimDb'>): number {
  return effectivePowerW(s.powerW, s.trimDb)
}

/** True when the trimmed power is above the model's continuous rating. */
export function isOverRated(s: Pick<PlacedSpeaker, 'powerW' | 'trimDb'>, model: SpeakerModel | undefined): boolean {
  return model !== undefined && s.powerW > 0 && speakerEffectivePowerW(s) > model.powerContinuousW
}

export interface LinkGroupSummary {
  group: LinkGroup
  members: PlacedSpeaker[]
}

/**
 * The speaker in a set that stops the set going further up (or down): one
 * already at MAX_TRIM_DB (or MIN_TRIM_DB). Linked speakers move together,
 * so one at a limit holds the whole group there.
 */
export function trimLimit(members: readonly PlacedSpeaker[]): { atMax?: PlacedSpeaker; atMin?: PlacedSpeaker } {
  return {
    atMax: members.find((s) => s.trimDb >= MAX_TRIM_DB),
    atMin: members.find((s) => s.trimDb <= MIN_TRIM_DB),
  }
}

/** The link groups that have at least one speaker in them, A to F. */
export function linkGroups(state: Pick<RoomState, 'speakers'>): LinkGroupSummary[] {
  return LINK_GROUPS.map((group) => ({ group, members: groupMembers(state, group) })).filter((g) => g.members.length > 0)
}

// ---------------------------------------------------------------- levels

/** Every placed speaker that can be calculated. Speakers whose model is missing are left out. */
export function soundSources(state: RoomState): SoundSource[] {
  const sources: SoundSource[] = []
  for (const s of state.speakers) {
    const model = findModel(state, s.modelId)
    if (model) {
      sources.push({
        id: s.id,
        sensitivityDb: model.sensitivityDb,
        powerW: s.powerW,
        position: speakerPoint(s),
        aimDeg: s.aimDeg,
        coverageHorizontalDeg: model.coverageHorizontalDeg,
        coverageVerticalDeg: model.coverageVerticalDeg,
        trimDb: s.trimDb,
      })
    }
  }
  return sources
}

/** The room as a box for the reverb sums. */
export function roomBox(state: RoomState): RoomBox {
  return { widthM: state.room.widthM, lengthM: state.room.lengthM, heightM: state.ceilingM, absorption: state.absorption }
}

export interface ReverbSummary {
  volumeM3: number
  surfaceM2: number
  rt60S: number
  roomConstantM2: number
}

/** The room's reverb figures (rule 6), worked out whether or not reverb is switched on. */
export function reverbSummary(state: RoomState): ReverbSummary {
  const box = roomBox(state)
  return { volumeM3: roomVolumeM3(box), surfaceM2: roomSurfaceM2(box), rt60S: rt60S(box), roomConstantM2: roomConstantM2(box) }
}

/** Options for the level sums: adds the room constant when reverb is on. */
export function levelOptions(state: RoomState): LevelOptions {
  return state.reverbOn ? { roomConstantM2: roomConstantM2(roomBox(state)) } : {}
}

/** The loudness map at standing ear height. */
export function loudnessMap(state: RoomState): LevelGrid {
  return levelGrid(state.room, soundSources(state), DEFAULT_EAR_HEIGHT_M, levelOptions(state))
}

/** Combined level at one spot at standing ear height, or null if nothing is heard. */
export function levelAt(state: RoomState, xM: number, yM: number): number | null {
  return listenerLevels(soundSources(state), { x: xM, y: yM, z: DEFAULT_EAR_HEIGHT_M }, levelOptions(state)).totalDb
}

export interface SpeakerRow {
  speakerId: string
  name: string
  role: SpeakerRole
  model: SpeakerModel | undefined
  powerW: number
  /** Level trim, dB. */
  trimDb: number
  /** Power with the trim applied: powerW × 10^(trim/10). */
  effectivePowerW: number
  linkGroup: LinkGroup | null
  distanceM: number
  /** Distance used in the formula: under 1 m counts as 1 m. (Rule 10) */
  formulaDistanceM: number
  /** Horizontal angle off the speaker's aim, degrees. */
  offAxisAngleDeg: number
  /** Off-axis loss, dB (0 or negative). (Rule 4) */
  offAxisDb: number
  /** Direct level at the ear, including the off-axis loss, or null when not heard. */
  directDb: number | null
  /** This speaker's reverberant level, or null when reverb is off or it is not heard. */
  reverbDb: number | null
  /** Direct and reverb combined: this speaker's level at the ear, or null when not heard. */
  splDb: number | null
  /** Delay this speaker plays with, ms. */
  delayMs: number
  /** True for a delay speaker whose delay could not be worked out (it plays with 0 ms). */
  delayUnset: boolean
  /** When its sound reaches the ear (delay + travel time), or null when not heard. */
  arrivalMs: number | null
  status: 'ok' | 'no-output' | 'model-missing'
}

export interface ListenerReport {
  listener: Listener
  rows: SpeakerRow[]
  /** Combined level, or null when no speaker is heard. */
  totalDb: number | null
  /** All the direct sound combined, or null when no speaker is heard. */
  directTotalDb: number | null
  /** All the reverberant sound combined, or null when reverb is off or nothing is heard. */
  reverbTotalDb: number | null
  /** True when the total is above 85 dB. (Rule 11) */
  tooLoud: boolean
  /** Rule 11: a loud arrival more than 30 ms after the first. */
  echoRisk: boolean
  /** Rule 11: a delay speaker is heard before the mains. */
  imageShift: boolean
}

export function listenerReport(state: RoomState, listenerId: string): ListenerReport | null {
  const listener = state.listeners.find((l) => l.id === listenerId)
  if (!listener) return null
  const ear = earPoint(listener)
  const delays = appliedDelaysMs(state)
  const unset = unsetDelayIds(state)

  const levels = listenerLevels(soundSources(state), ear, levelOptions(state))

  const rows: SpeakerRow[] = state.speakers.map((s) => {
    const model = findModel(state, s.modelId)
    const level = levels.sources.find((l) => l.id === s.id)
    const distanceM = level?.distanceM ?? distance3d(speakerPoint(s), ear)
    const splDb = level?.splDb ?? null
    const directDb = level?.directDb ?? null
    const delayMs = delays.get(s.id) ?? 0
    return {
      speakerId: s.id,
      name: s.name,
      role: s.role,
      model,
      powerW: s.powerW,
      trimDb: s.trimDb,
      effectivePowerW: speakerEffectivePowerW(s),
      linkGroup: s.linkGroup,
      distanceM,
      formulaDistanceM: Math.max(distanceM, MIN_DISTANCE_M),
      offAxisAngleDeg: level?.offAxisAngleDeg ?? 0,
      offAxisDb: level?.offAxisDb ?? 0,
      directDb,
      reverbDb: level?.reverbDb ?? null,
      splDb,
      delayMs,
      delayUnset: unset.has(s.id),
      arrivalMs: directDb === null ? null : arrivalTimeMs(delayMs, distanceM, state.temperatureC),
      status: !model ? 'model-missing' : s.powerW > 0 ? 'ok' : 'no-output',
    }
  })

  // Arrivals use the direct sound: the reverberant field has no single arrival time.
  const arrivals: Arrival[] = rows.flatMap((r) =>
    r.directDb === null || r.arrivalMs === null
      ? []
      : [{ id: r.speakerId, role: r.role, levelDb: r.directDb, arrivalMs: r.arrivalMs }],
  )
  const checks = hearingChecks(arrivals)
  const directs = rows.flatMap((r) => (r.directDb === null ? [] : [r.directDb]))
  const reverbs = rows.flatMap((r) => (r.reverbDb === null ? [] : [r.reverbDb]))

  return {
    listener,
    rows,
    totalDb: levels.totalDb,
    directTotalDb: directs.length > 0 ? combineLevelsDb(directs) : null,
    reverbTotalDb: reverbs.length > 0 ? combineLevelsDb(reverbs) : null,
    tooLoud: levels.totalDb !== null && levels.totalDb > HEARING_WARNING_DB,
    ...checks,
  }
}

// ---------------------------------------------------------------- sound travel

/** The height the sound travel is shown at: the selected listener's ears, or standing ear height. */
export function soundPlaneHeightM(state: RoomState): number {
  const l = state.listeners.find((x) => x.id === state.activeListenerId)
  return l ? l.earHeightM : DEFAULT_EAR_HEIGHT_M
}

export interface SoundFront {
  speakerId: string
  role: SpeakerRole
  /** The speaker point the front spreads from. */
  centre: Point3
  /** Radius of the sphere, metres. */
  radiusM: number
  /** Radius where it crosses the shown height, or null when it has not got there yet. */
  ringRadiusM: number | null
  /** The ring in segments, each with its direct level. Empty when there is no ring. */
  segments: RingSegment[]
}

/** Every sounding speaker's front at timeMs (speakers that have not started yet are left out). */
export function soundFronts(state: RoomState, timeMs: number, planeHeightM: number): SoundFront[] {
  const speedMps = speedOfSoundMps(state.temperatureC)
  const delays = appliedDelaysMs(state)
  const fronts: SoundFront[] = []
  for (const source of soundSources(state)) {
    if (source.powerW <= 0) continue
    const speaker = state.speakers.find((s) => s.id === source.id)!
    const radiusM = frontRadiusM(timeMs, delays.get(source.id) ?? 0, speedMps)
    if (radiusM === null) continue
    const ring = ringRadiusM(radiusM, source.position.z, planeHeightM)
    fronts.push({
      speakerId: source.id,
      role: speaker.role,
      centre: source.position,
      radiusM,
      ringRadiusM: ring,
      segments: ring === null ? [] : ringSegments(source, ring, planeHeightM),
    })
  }
  return fronts
}

/** The top of the fade scale for drawing fronts, dB, or null when nothing makes sound. */
export function soundFrontReferenceDb(state: RoomState): number | null {
  return frontReferenceDb(soundSources(state))
}

/**
 * When the last front has crossed the whole room at the shown height: the
 * latest of each sounding speaker's delay plus travel to its furthest room
 * corner. 0 when nothing makes sound.
 */
export function soundTravelEndMs(state: RoomState, planeHeightM: number): number {
  const delays = appliedDelaysMs(state)
  const { widthM, lengthM } = state.room
  const corners = [
    { x: 0, y: 0 },
    { x: widthM, y: 0 },
    { x: widthM, y: lengthM },
    { x: 0, y: lengthM },
  ].map((c) => ({ ...c, z: planeHeightM }))
  let endMs = 0
  for (const source of soundSources(state)) {
    if (source.powerW <= 0) continue
    const furthestM = Math.max(...corners.map((c) => distance3d(source.position, c)))
    endMs = Math.max(endMs, (delays.get(source.id) ?? 0) + travelTimeMs(furthestM, state.temperatureC))
  }
  return endMs
}

/** When the first direct sound reaches a listener, ms, or null when nothing reaches them. */
export function firstArrivalMs(state: RoomState, listenerId: string): number | null {
  const report = listenerReport(state, listenerId)
  const times = report ? report.rows.flatMap((r) => (r.arrivalMs === null ? [] : [r.arrivalMs])) : []
  return times.length > 0 ? Math.min(...times) : null
}
