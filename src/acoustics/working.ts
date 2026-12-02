/**
 * The intermediate numbers for showing working on the printed sheet, so a
 * reader can check each answer with a calculator. Every step uses the same
 * formulas as the rest of src/acoustics.
 */
import { MIN_DISTANCE_M, speedOfSoundMps, splAtDistanceDb } from './acoustics'
import { distance3d, type Point3 } from './geometry'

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
