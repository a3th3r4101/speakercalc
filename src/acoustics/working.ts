/**
 * The intermediate numbers for showing working on the printed sheet, so a
 * reader can check each answer with a calculator. Every step uses the same
 * formulas as the rest of src/acoustics.
 */
import { MIN_DISTANCE_M, speedOfSoundMps, splAtDistanceDb } from './acoustics'
import { distance3d, type Point3 } from './geometry'
import { directivityQ, powerLevelDb, reverbLevelDb } from './reverb'

export interface DistanceWorking {
  dxM: number
  dyM: number
  dzM: number
  distanceM: number
}

/** d = √(dx² + dy² + dz²). (Rule 3) */
export function distanceWorking(a: Point3, b: Point3): DistanceWorking {
  return { dxM: b.x - a.x, dyM: b.y - a.y, dzM: b.z - a.z, distanceM: distance3d(a, b) }
}

export interface SplWorking {
  sensitivityDb: number
  powerW: number
  /** The distance put into the formula: under 1 m counts as 1 m. (Rule 10) */
  formulaDistanceM: number
  /** 10·log10(P) */
  powerTermDb: number
  /** 20·log10(d) */
  distanceTermDb: number
  splDb: number
}

/** SPL = sensitivity + 10·log10(P) − 20·log10(d), step by step. (Rule 2) */
export function splWorking(sensitivityDb: number, powerW: number, distanceM: number): SplWorking {
  const formulaDistanceM = Math.max(distanceM, MIN_DISTANCE_M)
  return {
    sensitivityDb,
    powerW,
    formulaDistanceM,
    powerTermDb: 10 * Math.log10(powerW),
    distanceTermDb: 20 * Math.log10(formulaDistanceM),
    splDb: splAtDistanceDb(sensitivityDb, powerW, distanceM),
  }
}

export interface SpeedWorking {
  temperatureC: number
  /** 0.606 × T */
  temperatureTermMps: number
  speedMps: number
}

/** c = 331.3 + 0.606 × T, step by step. (Rule 1) */
export function speedWorking(temperatureC: number): SpeedWorking {
  return { temperatureC, temperatureTermMps: 0.606 * temperatureC, speedMps: speedOfSoundMps(temperatureC) }
}

export interface ReverbWorking {
  /** Coverage angles used for Q (capped at 180°). */
  horizontalDeg: number
  verticalDeg: number
  /** sin(H/2) × sin(V/2) */
  sineProduct: number
  /** asin of the sine product, degrees */
  asinDeg: number
  q: number
  /** 10·log10(P) */
  powerTermDb: number
  /** 10·log10(Q) */
  qTermDb: number
  powerLevelDb: number
  /** 10·log10(4 / R) */
  roomTermDb: number
  /** The speaker's level trim, dB (0 when not trimmed). */
  trimDb: number
  /** Lw + 10·log10(4 / R) + trim */
  reverbDb: number
}

/** One speaker's reverberant level, step by step. (Rule 6) */
export function reverbWorking(
  sensitivityDb: number,
  powerW: number,
  coverageHorizontalDeg: number,
  coverageVerticalDeg: number,
  roomConstant: number,
  trimDb = 0,
): ReverbWorking {
  const horizontalDeg = Math.min(coverageHorizontalDeg, 180)
  const verticalDeg = Math.min(coverageVerticalDeg, 180)
  const sineProduct = Math.sin(((horizontalDeg / 2) * Math.PI) / 180) * Math.sin(((verticalDeg / 2) * Math.PI) / 180)
  const q = directivityQ(coverageHorizontalDeg, coverageVerticalDeg)
  const lw = powerLevelDb(sensitivityDb, powerW, q)
  return {
    horizontalDeg,
    verticalDeg,
    sineProduct,
    asinDeg: (Math.asin(sineProduct) * 180) / Math.PI,
    q,
    powerTermDb: 10 * Math.log10(powerW),
    qTermDb: 10 * Math.log10(q),
    powerLevelDb: lw,
    roomTermDb: 10 * Math.log10(4 / roomConstant),
    trimDb,
    reverbDb: reverbLevelDb(lw, roomConstant) + trimDb,
  }
}
