/**
 * Horizontal coverage: how much quieter a speaker is off its aim. (CLAUDE.md rule 4)
 * Angles are compass-style: 0° points toward +y, 90° toward +x.
 */
import type { Point } from './geometry'

/**
 * Off-axis loss in dB (0 or negative) at theta degrees off the aim, for a
 * speaker with the given horizontal coverage (h = coverage ÷ 2):
 * - |theta| ≤ h: −6 × (1 − cos(90° × theta / h)), 0 dB on axis, −6 dB at the edge
 * - |theta| > h: −6 − 6 × (|theta| − h) / (180 − h), reaching −12 dB behind
 */
export function offAxisDb(thetaDeg: number, coverageHorizontalDeg: number): number {
  const theta = Math.min(Math.abs(thetaDeg), 180)
  const h = Math.min(coverageHorizontalDeg / 2, 180)
  if (theta <= h) return -6 * (1 - Math.cos(((90 * theta) / h) * (Math.PI / 180)))
  return -6 - (6 * (theta - h)) / (180 - h)
}

/** Compass bearing in degrees (0 to 360) from one point to another on the floor plan. */
export function bearingDeg(from: Point, to: Point): number {
  const deg = (Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI
  return (deg + 360) % 360
}

/** How far off the aim a point is, 0 to 180 degrees. 0 when the point is directly at the speaker. */
export function offAxisAngleDeg(speaker: Point, aimDeg: number, target: Point): number {
  if (speaker.x === target.x && speaker.y === target.y) return 0
  const diff = Math.abs(bearingDeg(speaker, target) - aimDeg) % 360
  return diff > 180 ? 360 - diff : diff
}
