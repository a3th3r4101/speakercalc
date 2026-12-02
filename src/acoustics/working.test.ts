import { describe, expect, it } from 'vitest'
import data from './hand-calculations.json'
import { speedOfSoundMps, splAtDistanceDb } from './acoustics'
import { distanceWorking, speedWorking, splWorking } from './working'

function handCase(id: string) {
  const c = data.cases.find((x) => x.id === id)
  if (!c) throw new Error(`No case "${id}"`)
  return c as unknown as { inputs: Record<string, number>; expected: Record<string, number | null> }
}

describe('SPL working', () => {
  it('ends at the exercise 1 answer from hand-calculations.json', () => {
    const { sensitivityDb, powerW, distanceM } = handCase('exercise-1').inputs
    const want = handCase('exercise-1').expected.splDb
    if (want === null || want === undefined) throw new Error('exercise-1 has no expected splDb yet')
    const w = splWorking(sensitivityDb, powerW, distanceM)
    expect(Math.abs(w.splDb - want)).toBeLessThanOrEqual(data.tolerance.db)
  })

  it('has steps that add up to the answer, so a reader can check it', () => {
    const w = splWorking(97, 100, 8)
    expect(w.sensitivityDb + w.powerTermDb - w.distanceTermDb).toBeCloseTo(w.splDb, 9)
    expect(w.splDb).toBeCloseTo(splAtDistanceDb(97, 100, 8), 9)
  })

  it('shows a distance under 1 m being counted as 1 m', () => {
    const w = splWorking(97, 100, 0.4)
    expect(w.formulaDistanceM).toBe(1)
    expect(w.distanceTermDb).toBe(0)
  })
})

describe('distance working', () => {
  it('gives each side and the 3D distance', () => {
    const w = distanceWorking({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 12 })
    expect(w).toMatchObject({ dxM: 3, dyM: 4, dzM: 12 })
    expect(w.distanceM).toBeCloseTo(13, 9)
  })
})

describe('speed of sound working', () => {
  it('has steps that add up to the speed of sound', () => {
    const w = speedWorking(20)
    expect(331.3 + w.temperatureTermMps).toBeCloseTo(w.speedMps, 9)
    expect(w.speedMps).toBeCloseTo(speedOfSoundMps(20), 9)
  })
})
