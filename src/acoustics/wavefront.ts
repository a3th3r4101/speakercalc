/**
 * How each speaker's direct sound spreads through the room over time, for
 * the sound travel animation. The sound leaves a speaker when its delay is
 * over and spreads as a sphere at the speed of sound (rule 1). Only the
 * direct sound: wall reflections are out of scope, so a front stops at the
 * walls, and the reverberant field has no front.
 */
import { splAtDistanceDb } from './acoustics'
import { directionFromBearing, type Point3 } from './geometry'
import { listenerLevels, type SoundSource } from './levels'

/** Radius of a speaker's sound front at timeMs, metres, or null before the speaker starts. */
export function frontRadiusM(timeMs: number, delayMs: number, speedMps: number): number | null {
  const sinceStartMs = timeMs - delayMs
  if (!Number.isFinite(sinceStartMs) || sinceStartMs < 0) return null
  return (sinceStartMs * speedMps) / 1000
}

/**
 * Where a sphere of radiusM around a speaker at speakerHeightM crosses the
 * level plane planeHeightM: the radius of that circle, metres, or null when
 * the sphere has not reached the plane yet.
 */
export function ringRadiusM(radiusM: number, speakerHeightM: number, planeHeightM: number): number | null {
  const dz = speakerHeightM - planeHeightM
  if (radiusM < Math.abs(dz)) return null
  return Math.sqrt(radiusM * radiusM - dz * dz)
}

export interface RingSegment {
  /** Compass bearings the segment runs between, degrees. */
  fromDeg: number
  toDeg: number
  /** Direct level on the front in the middle of the segment, dB (rules 2 and 4, with trim). */
  levelDb: number
}

/**
 * A ring split into segments, each with the direct level the front carries
 * there. The level is the same sum as at a listener: inverse square, off-aim
 * loss and trim.
 */
export function ringSegments(source: SoundSource, ringRM: number, planeHeightM: number, segments = 48): RingSegment[] {
  if (source.powerW <= 0) return []
  const step = 360 / segments
  const out: RingSegment[] = []
  for (let i = 0; i < segments; i++) {
    const d = directionFromBearing((i + 0.5) * step)
    const at = { x: source.position.x + d.x * ringRM, y: source.position.y + d.y * ringRM, z: planeHeightM }
    const level = listenerLevels([source], at).sources[0].directDb
    if (level !== null) out.push({ fromDeg: i * step, toDeg: (i + 1) * step, levelDb: level })
  }
  return out
}

/** The loudest on-axis level any speaker gives at 1 m: the top of the fade scale, dB. */
export function frontReferenceDb(sources: readonly SoundSource[]): number | null {
  const levels = sources
    .filter((s) => s.powerW > 0)
    .map((s) => splAtDistanceDb(s.sensitivityDb, s.powerW, 1) + (s.trimDb ?? 0))
  return levels.length > 0 ? Math.max(...levels) : null
}

/** How many dB below the reference a front fades out over. */
export const FRONT_FADE_RANGE_DB = 40

/**
 * How strongly to draw a front: 1 at the reference level, fading in
 * proportion to dB down to a faint 0.06 at FRONT_FADE_RANGE_DB below.
 */
export function frontOpacity(levelDb: number, referenceDb: number): number {
  const t = (levelDb - (referenceDb - FRONT_FADE_RANGE_DB)) / FRONT_FADE_RANGE_DB
  if (!Number.isFinite(t)) return 0.06
  return Math.min(1, Math.max(0.06, t))
}

/**
 * Points along part of a ring, for drawing it as a curve: one point at
 * least every 7.5°, unless `steps` is given.
 */
export function segmentPoints(
  centre: Point3,
  ringRM: number,
  planeHeightM: number,
  seg: Pick<RingSegment, 'fromDeg' | 'toDeg'>,
  steps = Math.max(2, Math.ceil(Math.abs(seg.toDeg - seg.fromDeg) / 7.5)),
): Point3[] {
  const pts: Point3[] = []
  for (let i = 0; i <= steps; i++) {
    const d = directionFromBearing(seg.fromDeg + ((seg.toDeg - seg.fromDeg) * i) / steps)
    pts.push({ x: centre.x + d.x * ringRM, y: centre.y + d.y * ringRM, z: planeHeightM })
  }
  return pts
}

export interface RingRun {
  fromDeg: number
  toDeg: number
  /** How strongly to draw this run, rounded to 1/OPACITY_STEPS. */
  opacity: number
}

/** Opacity is drawn in this many steps, so neighbouring segments can be joined. */
export const OPACITY_STEPS = 20

/**
 * Joins neighbouring ring segments that draw at the same (rounded) strength
 * into one run, so a ring needs a handful of lines instead of one per
 * segment. A run may start below 0° when it wraps round past north.
 */
export function ringRuns(segments: readonly RingSegment[], referenceDb: number): RingRun[] {
  const runs: RingRun[] = []
  for (const seg of segments) {
    const opacity = Math.round(frontOpacity(seg.levelDb, referenceDb) * OPACITY_STEPS) / OPACITY_STEPS
    const last = runs[runs.length - 1]
    if (last && last.opacity === opacity && Math.abs(last.toDeg - seg.fromDeg) < 1e-9) last.toDeg = seg.toDeg
    else runs.push({ fromDeg: seg.fromDeg, toDeg: seg.toDeg, opacity })
  }
  // Join the last run onto the first when the ring is whole and they match across 0°.
  if (runs.length > 1) {
    const first = runs[0]
    const last = runs[runs.length - 1]
    if (first.opacity === last.opacity && Math.abs(last.toDeg - 360 - first.fromDeg) < 1e-9) {
      first.fromDeg = last.fromDeg - 360
      runs.pop()
    }
  }
  return runs
}
