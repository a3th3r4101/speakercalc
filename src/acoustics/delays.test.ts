import { describe, expect, it } from 'vitest'
import data from './hand-calculations.json'
import { travelTimeMs } from './acoustics'
import { arrivalTimeMs, delayForSpeaker, hearingChecks, type Arrival } from './delays'

/** Expected numbers come from hand-calculations.json, never typed in here. */
function handCase(id: string) {
  const c = data.cases.find((x) => x.id === id)
  if (!c) throw new Error(`No case "${id}"`)
  return c as unknown as { inputs: Record<string, number>; expected: Record<string, number | null> }
}

describe('delay for a delay speaker', () => {
  it('matches exercises 4 and 5', () => {
    for (const id of ['exercise-4', 'exercise-5']) {
      const { mainDistanceM, delayDistanceM, temperatureC, offsetMs } = handCase(id).inputs
      const want = handCase(id).expected.delayMs
      if (want === null || want === undefined) throw new Error(`Case "${id}" has no expected delayMs yet`)
      const r = delayForSpeaker(mainDistanceM, delayDistanceM, temperatureC, offsetMs)
      expect(Math.abs(r.delayMs - want)).toBeLessThanOrEqual(data.tolerance.ms)
      expect(r.clamped).toBe(false)
    }
  })

  it('clamps a negative delay to 0 and says so', () => {
    // Delay speaker 30 m away, main only 5 m away: sound from the main is already late enough.
    const r = delayForSpeaker(5, 30, 20, 15)
    expect(r.delayMs).toBe(0)
    expect(r.clamped).toBe(true)
    expect(r.unclampedMs).toBeLessThan(0)
  })
})

describe('arrival time', () => {
  it('is the delay plus the travel time', () => {
    expect(arrivalTimeMs(10, 8, 20)).toBeCloseTo(10 + travelTimeMs(8, 20), 9)
  })

  it('makes a delay speaker set by the formula arrive exactly offset ms after the main', () => {
    const r = delayForSpeaker(20, 5, 20, 15)
    const main = arrivalTimeMs(0, 20, 20)
    const delay = arrivalTimeMs(r.delayMs, 5, 20)
    expect(delay - main).toBeCloseTo(15, 9)
  })
})

describe('hearing checks', () => {
  const a = (id: string, role: Arrival['role'], levelDb: number, arrivalMs: number): Arrival => ({
    id,
    role,
    levelDb,
    arrivalMs,
  })

  it('finds nothing wrong with a well-set delay', () => {
    expect(hearingChecks([a('m', 'main', 90, 58), a('d', 'delay', 95, 73)])).toEqual({
      echoRisk: false,
      imageShift: false,
    })
  })

  it('flags an echo when a loud arrival comes more than 30 ms after the first', () => {
    expect(hearingChecks([a('m', 'main', 90, 10), a('d', 'delay', 95, 41)]).echoRisk).toBe(true)
  })

  it('ignores a late arrival more than 10 dB below the loudest', () => {
    expect(hearingChecks([a('m', 'main', 95, 10), a('d', 'delay', 84, 60)]).echoRisk).toBe(false)
  })

  it('flags the image shifting when a delay speaker arrives before the mains', () => {
    expect(hearingChecks([a('m', 'main', 90, 58), a('d', 'delay', 95, 20)]).imageShift).toBe(true)
  })

  it('has nothing to check with no arrivals', () => {
    expect(hearingChecks([])).toEqual({ echoRisk: false, imageShift: false })
  })
})
