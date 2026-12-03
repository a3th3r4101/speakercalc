import { describe, expect, it } from 'vitest'
import { speedOfSoundMps, splAtDistanceDb, travelTimeMs } from './acoustics'
import { offAxisAngleDeg, offAxisDb } from './coverage'
import { distance, distance3d } from './geometry'
import { listenerLevels, type SoundSource } from './levels'
import {
  FRONT_FADE_RANGE_DB,
  frontOpacity,
  frontRadiusM,
  frontReferenceDb,
  OPACITY_STEPS,
  ringRuns,
  ringRadiusM,
  ringSegments,
  segmentPoints,
} from './wavefront'

const source: SoundSource = {
  id: 's',
  sensitivityDb: 97,
  powerW: 300,
  position: { x: 4, y: 2, z: 3.5 },
  aimDeg: 20,
  coverageHorizontalDeg: 90,
  coverageVerticalDeg: 60,
  trimDb: -2,
}
const ear = { x: 9, y: 11, z: 1.7 }

describe('sound front', () => {
  it('has not started before the delay, and starts at the speaker', () => {
    const c = speedOfSoundMps(20)
    expect(frontRadiusM(14.9, 15, c)).toBeNull()
    expect(frontRadiusM(15, 15, c)).toBe(0)
  })

  it('reaches a listener exactly at the arrival time (delay + travel)', () => {
    const delayMs = 12.5
    const arrivalMs = delayMs + travelTimeMs(distance3d(source.position, ear), 20)
    const r = frontRadiusM(arrivalMs, delayMs, speedOfSoundMps(20))!
    expect(r).toBeCloseTo(distance3d(source.position, ear), 9)
    // At ear height, the ring then passes through the listener.
    expect(ringRadiusM(r, source.position.z, ear.z)).toBeCloseTo(distance(source.position, ear), 9)
  })

  it('does not cross a level until it has dropped (or risen) that far', () => {
    const dz = source.position.z - ear.z
    expect(ringRadiusM(dz * 0.99, source.position.z, ear.z)).toBeNull()
    expect(ringRadiusM(dz, source.position.z, ear.z)).toBeCloseTo(0, 9)
  })

  it('carries the same direct level a listener on the ring would get', () => {
    const r = distance(source.position, ear)
    const segs = ringSegments(source, r, ear.z, 360)
    for (const seg of segs.filter((_, i) => i % 45 === 0)) {
      const [, mid] = segmentPoints(source.position, r, ear.z, seg, 2)
      const expectedDb = listenerLevels([source], mid).sources[0].directDb!
      expect(seg.levelDb).toBeCloseTo(expectedDb, 9)
      const byHand =
        splAtDistanceDb(source.sensitivityDb, source.powerW, distance3d(source.position, mid)) +
        offAxisDb(offAxisAngleDeg(source.position, source.aimDeg!, mid), source.coverageHorizontalDeg!) +
        source.trimDb!
      expect(seg.levelDb).toBeCloseTo(byHand, 9)
    }
  })

  it('is loudest on the aim and quietest behind', () => {
    const segs = ringSegments(source, 6, ear.z, 72)
    const loudest = segs.reduce((a, b) => (b.levelDb > a.levelDb ? b : a))
    const quietest = segs.reduce((a, b) => (b.levelDb < a.levelDb ? b : a))
    const mid = (s: { fromDeg: number; toDeg: number }) => (s.fromDeg + s.toDeg) / 2
    expect(Math.abs(mid(loudest) - source.aimDeg!)).toBeLessThanOrEqual(5)
    expect(Math.abs(mid(quietest) - (source.aimDeg! + 180))).toBeLessThanOrEqual(5)
  })

  it('has no front for a speaker with no output', () => {
    expect(ringSegments({ ...source, powerW: 0 }, 5, 1.7)).toEqual([])
    expect(frontReferenceDb([{ ...source, powerW: 0 }])).toBeNull()
  })

  it('fades in step with level: full at the 1 m reference, faint far below it', () => {
    const ref = frontReferenceDb([source])!
    expect(ref).toBeCloseTo(splAtDistanceDb(source.sensitivityDb, source.powerW, 1) + source.trimDb!, 9)
    expect(frontOpacity(ref, ref)).toBe(1)
    expect(frontOpacity(ref - FRONT_FADE_RANGE_DB / 2, ref)).toBeCloseTo(0.5, 9)
    expect(frontOpacity(ref - 2 * FRONT_FADE_RANGE_DB, ref)).toBeGreaterThan(0)
    expect(frontOpacity(Number.NaN, ref)).toBeGreaterThan(0)
  })
})

describe('joining a ring into runs', () => {
  const segs = ringSegments(source, 6, 1.7, 48)
  const ref = frontReferenceDb([source])!

  it('covers the whole ring once, in order', () => {
    const runs = ringRuns(segs, ref)
    expect(runs.reduce((a, r) => a + (r.toDeg - r.fromDeg), 0)).toBeCloseTo(360, 9)
    for (let i = 1; i < runs.length; i++) expect(runs[i].fromDeg).toBeCloseTo(runs[i - 1].toDeg, 9)
  })

  it('draws each part within one step of its own strength, with far fewer lines', () => {
    const runs = ringRuns(segs, ref)
    expect(runs.length).toBeLessThan(segs.length / 2)
    for (const seg of segs) {
      const mid = (seg.fromDeg + seg.toDeg) / 2
      const run = runs.find((r) => (mid >= r.fromDeg && mid <= r.toDeg) || (mid - 360 >= r.fromDeg && mid - 360 <= r.toDeg))!
      expect(Math.abs(run.opacity - frontOpacity(seg.levelDb, ref))).toBeLessThanOrEqual(0.5 / OPACITY_STEPS + 1e-9)
    }
  })

  it('is one run for a speaker that sounds the same all round', () => {
    const omni = { ...source, aimDeg: undefined, coverageHorizontalDeg: undefined }
    const runs = ringRuns(ringSegments(omni, 6, 1.7, 48), ref)
    expect(runs).toHaveLength(1)
    expect(runs[0].toDeg - runs[0].fromDeg).toBeCloseTo(360, 9)
  })

  it('draws a whole run as a smooth curve on the ring', () => {
    const pts = segmentPoints(source.position, 6, 1.7, { fromDeg: -30, toDeg: 60 })
    expect(pts.length).toBeGreaterThanOrEqual(13)
    expect(pts.every((p) => Math.abs(Math.hypot(p.x - source.position.x, p.y - source.position.y) - 6) < 1e-9)).toBe(true)
  })
})
