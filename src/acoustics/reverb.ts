/**
 * Statistical (Sabine) reverberation. (CLAUDE.md rule 6) The reverberant
 * level is the same everywhere in the room.
 */

export interface RoomBox {
  widthM: number
  lengthM: number
  heightM: number
  /** Average absorption coefficient, more than 0 and less than 1. */
  absorption: number
}

/** V = W × L × H, m³ */
export function roomVolumeM3(r: RoomBox): number {
  return r.widthM * r.lengthM * r.heightM
}

/** S = 2(WL + WH + LH), m² */
export function roomSurfaceM2(r: RoomBox): number {
  return 2 * (r.widthM * r.lengthM + r.widthM * r.heightM + r.lengthM * r.heightM)
}

/** RT60 = 0.161 × V / (S × a), seconds */
export function rt60S(r: RoomBox): number {
  return (0.161 * roomVolumeM3(r)) / (roomSurfaceM2(r) * r.absorption)
}

/** Room constant R = S × a / (1 − a), m² */
export function roomConstantM2(r: RoomBox): number {
  return (roomSurfaceM2(r) * r.absorption) / (1 - r.absorption)
}

/**
 * Directivity Q = 180 / asin(sin(H/2) × sin(V/2)), angles in degrees.
 * Coverage angles above 180° are treated as 180° (the formula breaks past
 * that), so Q is never below 2.
 */
export function directivityQ(coverageHorizontalDeg: number, coverageVerticalDeg: number): number {
  const rad = (deg: number) => (Math.min(deg, 180) / 2) * (Math.PI / 180)
  const x = Math.sin(rad(coverageHorizontalDeg)) * Math.sin(rad(coverageVerticalDeg))
  return 180 / ((Math.asin(x) * 180) / Math.PI)
}

/** Sound power level Lw = sensitivity + 10·log10(P) + 11 − 10·log10(Q), dB */
export function powerLevelDb(sensitivityDb: number, powerW: number, q: number): number {
  return sensitivityDb + 10 * Math.log10(powerW) + 11 - 10 * Math.log10(q)
}

/** Reverberant level Lrev = Lw + 10·log10(4 / R), dB */
export function reverbLevelDb(powerLevel: number, roomConstant: number): number {
  return powerLevel + 10 * Math.log10(4 / roomConstant)
}
