/**
 * Core acoustics formulas. Every formula here is written down in CLAUDE.md
 * ("The acoustics rules"); the rule number is in each doc comment.
 *
 * Pure functions only: numbers in, numbers out. Units are in the names:
 * metres (M), milliseconds (Ms), watts (W), decibels (Db), °C (C).
 */

/** Distances below this are treated as this, so levels never go infinite. (Rule 10) */
export const MIN_DISTANCE_M = 1

/** Default precedence (Haas) offset added to every delay time. (Rule 7) */
export const DEFAULT_OFFSET_MS = 15

/** Spare level added on top of a target SPL when sizing amplifiers. (Rule 8) */
export const DEFAULT_HEADROOM_DB = 10

/** The level increase we treat as "sounds twice as loud". (Rule 9) */
export const TWICE_AS_LOUD_DB = 10

/** Speed of sound in air, in m/s: c = 331.3 + 0.606 × T. (Rule 1) */
export function speedOfSoundMps(temperatureC: number): number {
  return 331.3 + 0.606 * temperatureC
}

/**
 * SPL in dB from one speaker, on axis, in free field (inverse square law):
 * SPL = sensitivity + 10·log10(P) − 20·log10(d). (Rule 2)
 * Distances under 1 m count as 1 m. (Rule 10)
 * Power must be above 0 W; callers treat 0 W as "no output" and leave the
 * speaker out instead of calling this.
 */
export function splAtDistanceDb(sensitivityDb: number, powerW: number, distanceM: number): number {
  const d = Math.max(distanceM, MIN_DISTANCE_M)
  return sensitivityDb + 10 * Math.log10(powerW) - 20 * Math.log10(d)
}

/**
 * Total level of several sources, by power summation:
 * total = 10·log10(Σ 10^(L/10)). (Rule 5)
 * Returns -Infinity for an empty list, meaning silence. Callers should not
 * display that as a number.
 */
export function combineLevelsDb(levelsDb: readonly number[]): number {
  const sum = levelsDb.reduce((acc, level) => acc + 10 ** (level / 10), 0)
  return 10 * Math.log10(sum)
}

/** Time in ms for sound to travel distanceM through air at temperatureC. */
export function travelTimeMs(distanceM: number, temperatureC: number): number {
  return (distanceM / speedOfSoundMps(temperatureC)) * 1000
}

/**
 * Delay time in ms for a delay speaker, measured at one listener:
 * delay = (dMain − dDelay) / c × 1000 + offset. (Rule 7)
 * Never below 0 ms: a negative result is clamped to 0 and the caller warns.
 */
export function delayTimeMs(
  mainDistanceM: number,
  delayDistanceM: number,
  temperatureC: number,
  offsetMs: number = DEFAULT_OFFSET_MS,
): number {
  const c = speedOfSoundMps(temperatureC)
  const delay = ((mainDistanceM - delayDistanceM) / c) * 1000 + offsetMs
  return Math.max(delay, 0)
}

/**
 * Amplifier power in W needed to reach a target SPL at a distance, with
 * headroom: P = 10^((target + headroom − sensitivity + 20·log10(d)) / 10).
 * (Rule 8). Pass headroomDb = 0 for the bare figure.
 */
export function powerForTargetSplW(
  targetDb: number,
  sensitivityDb: number,
  distanceM: number,
  headroomDb: number = DEFAULT_HEADROOM_DB,
): number {
  const d = Math.max(distanceM, MIN_DISTANCE_M)
  return 10 ** ((targetDb + headroomDb - sensitivityDb + 20 * Math.log10(d)) / 10)
}

/** Power in W after raising the level by increaseDb: P × 10^(increase/10). */
export function powerForIncreaseW(startPowerW: number, increaseDb: number): number {
  return startPowerW * 10 ** (increaseDb / 10)
}

/** A level change in dB as an amplitude (signal) ratio: 10^(dB/20). +6 dB is about 2×. */
export function dbToAmplitude(db: number): number {
  return 10 ** (db / 20)
}
