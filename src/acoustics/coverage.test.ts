import { describe, expect, it } from 'vitest'
import { bearingDeg, offAxisAngleDeg, offAxisDb } from './coverage'
import { expected, handCase, tolerance } from './handCases'

describe('off-axis loss (rule 4)', () => {
  it('matches the hand-checked cases inside, at the edge, to the side and behind', () => {
    for (const id of ['coverage-inside', 'coverage-edge', 'coverage-side', 'coverage-behind']) {
      const { offAxisDeg, coverageHorizontalDeg } = handCase(id).inputs
      expect(Math.abs(offAxisDb(offAxisDeg, coverageHorizontalDeg) - expected(id, 'offAxisDb'))).toBeLessThanOrEqual(
        tolerance('db'),
      )
    }
  })

  it('is 0 dB on axis', () => {
    expect(offAxisDb(0, 90)).toBeCloseTo(0, 9)
  })

  it('is the same either side of the aim', () => {
    expect(offAxisDb(-30, 90)).toBeCloseTo(offAxisDb(30, 90), 9)
  })

  it('never gets louder as you move further off axis', () => {
    let last = offAxisDb(0, 75)
    for (let t = 1; t <= 180; t++) {
      const now = offAxisDb(t, 75)
      expect(now).toBeLessThanOrEqual(last + 1e-9)
      last = now
    }
  })

  it('joins up at the edge of coverage (no jump)', () => {
    expect(offAxisDb(45 - 1e-6, 90)).toBeCloseTo(offAxisDb(45 + 1e-6, 90), 4)
  })
})

describe('angles', () => {
  it('uses compass bearings: 0° is +y, 90° is +x', () => {
    expect(bearingDeg({ x: 0, y: 0 }, { x: 0, y: 5 })).toBeCloseTo(0, 9)
    expect(bearingDeg({ x: 0, y: 0 }, { x: 5, y: 0 })).toBeCloseTo(90, 9)
    expect(bearingDeg({ x: 0, y: 0 }, { x: 0, y: -5 })).toBeCloseTo(180, 9)
    expect(bearingDeg({ x: 0, y: 0 }, { x: -5, y: 0 })).toBeCloseTo(270, 9)
  })

  it('measures off-axis angle the short way round', () => {
    expect(offAxisAngleDeg({ x: 0, y: 0 }, 350, { x: 0, y: 5 })).toBeCloseTo(10, 9)
    expect(offAxisAngleDeg({ x: 0, y: 0 }, 0, { x: 0, y: -5 })).toBeCloseTo(180, 9)
  })

  it('is 0 when the listener is directly under the speaker', () => {
    expect(offAxisAngleDeg({ x: 3, y: 3 }, 120, { x: 3, y: 3 })).toBe(0)
  })
})
