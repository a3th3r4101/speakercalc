/**
 * Delay speakers and the hearing checks that depend on arrival times.
 * Formulas from CLAUDE.md rules 7 and 11.
 */
import { delayTimeMs, travelTimeMs } from './acoustics'

/** Arrivals closer than this to the loudest level count for the echo check. (Rule 11) */
export const ECHO_LEVEL_WINDOW_DB = 10
/** Arrivals later than this after the first one risk being heard as an echo. (Rule 11) */
export const ECHO_GAP_MS = 30

export interface DelayResult {
  /** Delay to set on the delay speaker, never below 0. */
  delayMs: number
  /** True when the formula gave less than 0 and the delay was clamped to 0. (Rule 7) */
  clamped: boolean
  /** The delay before clamping, for showing the working. */
  unclampedMs: number
}

/**
 * Delay for a delay speaker, measured at one listener:
 * (dMain − dDelay) / c × 1000 + offset, never below 0. (Rule 7)
 */
export function delayForSpeaker(
  mainDistanceM: number,
  delayDistanceM: number,
  temperatureC: number,
  offsetMs: number,
): DelayResult {
  const unclampedMs =
    travelTimeMs(mainDistanceM, temperatureC) - travelTimeMs(delayDistanceM, temperatureC) + offsetMs
  const delayMs = delayTimeMs(mainDistanceM, delayDistanceM, temperatureC, offsetMs)
  return { delayMs, clamped: unclampedMs < 0, unclampedMs }
}

export interface Arrival {
  id: string
  role: 'main' | 'delay'
  /** Level at the listener, dB. */
  levelDb: number
  /** When the sound reaches the listener: the speaker's delay plus travel time, ms. */
  arrivalMs: number
}

/** Arrival time at a listener: electronic delay plus time of flight. */
export function arrivalTimeMs(delayMs: number, distanceM: number, temperatureC: number): number {
  return delayMs + travelTimeMs(distanceM, temperatureC)
}

export interface HearingChecks {
  /** An arrival within 10 dB of the loudest comes more than 30 ms after the first. (Rule 11) */
  echoRisk: boolean
  /** A delay speaker's sound arrives before every main speaker's sound. (Rule 11) */
  imageShift: boolean
}

export function hearingChecks(arrivals: readonly Arrival[]): HearingChecks {
  if (arrivals.length === 0) return { echoRisk: false, imageShift: false }
  const loudest = Math.max(...arrivals.map((a) => a.levelDb))
  const first = Math.min(...arrivals.map((a) => a.arrivalMs))
  const echoRisk = arrivals.some(
    (a) => a.levelDb >= loudest - ECHO_LEVEL_WINDOW_DB && a.arrivalMs - first > ECHO_GAP_MS,
  )
  const mains = arrivals.filter((a) => a.role === 'main')
  const delays = arrivals.filter((a) => a.role === 'delay')
  const imageShift =
    mains.length > 0 &&
    delays.length > 0 &&
    Math.min(...delays.map((a) => a.arrivalMs)) < Math.min(...mains.map((a) => a.arrivalMs))
  return { echoRisk, imageShift }
}
