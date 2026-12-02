import { describe, expect, it } from 'vitest'
import data from './hand-calculations.json'
import {
  TWICE_AS_LOUD_DB,
  combineLevelsDb,
  delayTimeMs,
  powerForIncreaseW,
  powerForTargetSplW,
  speedOfSoundMps,
  splAtDistanceDb,
} from './acoustics'

/**
 * Every expected number in this file is read from hand-calculations.json,
 * which people own. Never type an expected number into a test.
 */

type Unit = keyof typeof data.tolerance

interface Case {
  id: string
  inputs: Record<string, number | number[] | undefined>
  expected: Record<string, number | null | undefined>
}

const cases = data.cases as Case[]

function findCase(id: string): Case {
  const found = cases.find((c) => c.id === id)
  if (!found) throw new Error(`No case "${id}" in hand-calculations.json`)
  return found
}

function input(id: string, key: string): number {
  const value = findCase(id).inputs[key]
  if (typeof value !== 'number') throw new Error(`Case "${id}" has no numeric input "${key}"`)
  return value
}

function levels(id: string): number[] {
  const value = findCase(id).inputs.levelsDb
  if (!Array.isArray(value)) throw new Error(`Case "${id}" has no levelsDb input`)
  return value
}

/** The expected answer. A null answer fails the test instead of skipping it. */
function expected(id: string, key: string): number {
  const value = findCase(id).expected[key]
  if (value === null || value === undefined) {
    throw new Error(`Case "${id}" has no expected "${key}" yet. Work it out by hand first.`)
  }
  return value
}

/** Passes when actual is within the file's tolerance for that unit. */
function expectClose(actual: number, want: number, unit: Unit): void {
  expect(Math.abs(actual - want)).toBeLessThanOrEqual(data.tolerance[unit])
}

function splCase(id: string): number {
  return splAtDistanceDb(input(id, 'sensitivityDb'), input(id, 'powerW'), input(id, 'distanceM'))
}

function delayCase(id: string): number {
  return delayTimeMs(
    input(id, 'mainDistanceM'),
    input(id, 'delayDistanceM'),
    input(id, 'temperatureC'),
    input(id, 'offsetMs'),
  )
}

describe('speed of sound', () => {
  it('matches the value you chose for 20 °C', () => {
    const id = 'speed-of-sound-20c'
    expectClose(speedOfSoundMps(input(id, 'temperatureC')), expected(id, 'metresPerSecond'), 'metresPerSecond')
  })

  it('is faster on a 35 °C day', () => {
    expect(speedOfSoundMps(35)).toBeGreaterThan(speedOfSoundMps(20))
  })
})

describe('SPL at a distance from one speaker', () => {
  it('matches the worked example', () => {
    expectClose(splCase('worked-example'), expected('worked-example', 'splDb'), 'db')
  })

  it('matches exercises 1, 2 and 7', () => {
    for (const id of ['exercise-1', 'exercise-2', 'exercise-7']) {
      expectClose(splCase(id), expected(id, 'splDb'), 'db')
    }
  })

  it('drops by about 6 dB when the distance doubles', () => {
    const near = splAtDistanceDb(97, 100, 8)
    const far = splAtDistanceDb(97, 100, 16)
    expect(near - far).toBeCloseTo(6.02, 2)
  })

  it('rises by about 3 dB when the power doubles', () => {
    const low = splAtDistanceDb(97, 100, 8)
    const high = splAtDistanceDb(97, 200, 8)
    expect(high - low).toBeCloseTo(3.01, 2)
  })

  it('treats any distance under 1 m as 1 m (CLAUDE.md rule 10)', () => {
    const atOneMetre = splAtDistanceDb(97, 100, 1)
    expect(splAtDistanceDb(97, 100, 0)).toBe(atOneMetre)
    expect(splAtDistanceDb(97, 100, 0.3)).toBe(atOneMetre)
    expect(Number.isFinite(splAtDistanceDb(97, 100, 0))).toBe(true)
  })
})

describe('combining several speakers', () => {
  it('matches exercises 3a and 3b', () => {
    for (const id of ['exercise-3a', 'exercise-3b']) {
      expectClose(combineLevelsDb(levels(id)), expected(id, 'totalDb'), 'db')
    }
  })

  it('one speaker on its own is unchanged', () => {
    expect(combineLevelsDb([95])).toBeCloseTo(95, 6)
  })
})

describe('delay time', () => {
  it('matches exercises 4 and 5', () => {
    for (const id of ['exercise-4', 'exercise-5']) {
      expectClose(delayCase(id), expected(id, 'delayMs'), 'ms')
    }
  })

  it('includes the precedence offset', () => {
    const withOffset = delayTimeMs(20, 5, 20, 15)
    const withoutOffset = delayTimeMs(20, 5, 20, 0)
    expect(withOffset - withoutOffset).toBeCloseTo(15, 6)
  })

  it('uses a 15 ms offset by default (CLAUDE.md rule 7)', () => {
    expect(delayTimeMs(20, 5, 20)).toBeCloseTo(delayTimeMs(20, 5, 20, 15), 6)
  })

  it('gets shorter on a hot day', () => {
    expect(delayTimeMs(20, 5, 35, 15)).toBeLessThan(delayTimeMs(20, 5, 20, 15))
  })

  it('is never negative', () => {
    // Delay speaker further from the listener than the main speaker.
    expect(delayTimeMs(5, 30, 20, 15)).toBe(0)
  })
})

describe('amplifier power for a target SPL', () => {
  it('matches exercise 6', () => {
    const id = 'exercise-6'
    expect(TWICE_AS_LOUD_DB).toBe(expected(id, 'increaseDb'))
    expectClose(powerForIncreaseW(input(id, 'startPowerW'), TWICE_AS_LOUD_DB), expected(id, 'powerW'), 'w')
  })

  it('needs ten times the power for 10 dB more', () => {
    const base = powerForTargetSplW(100, 97, 8, 0)
    const louder = powerForTargetSplW(110, 97, 8, 0)
    expect(louder / base).toBeCloseTo(10, 6)
  })

  it('is the inverse of the SPL formula when there is no headroom', () => {
    const powerW = powerForTargetSplW(100, 97, 8, 0)
    expect(splAtDistanceDb(97, powerW, 8)).toBeCloseTo(100, 6)
  })

  it('adds 10 dB headroom by default (CLAUDE.md rule 8)', () => {
    const bare = powerForTargetSplW(100, 97, 8, 0)
    expect(powerForTargetSplW(100, 97, 8)).toBeCloseTo(bare * 10, 6)
  })
})
