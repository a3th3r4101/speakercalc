/** Error messages for number boxes. The rules themselves live in src/state. */
import {
  MAX_ABSORPTION,
  MAX_CEILING_M,
  MIN_ABSORPTION,
  MIN_CEILING_M,
  isValidAbsorption,
  isValidCeilingM,
  MAX_HEIGHT_M,
  MAX_OFFSET_MS,
  MAX_TEMPERATURE_C,
  MIN_HEIGHT_M,
  MIN_OFFSET_MS,
  MIN_TEMPERATURE_C,
  isValidHeightM,
  isValidOffsetMs,
  isValidTemperatureC,
} from '../state/room'

export function heightError(n: number): string | null {
  return isValidHeightM(n) ? null : `Use ${MIN_HEIGHT_M} to ${MAX_HEIGHT_M} m`
}

export function temperatureError(n: number): string | null {
  return isValidTemperatureC(n) ? null : `Use ${MIN_TEMPERATURE_C} to ${MAX_TEMPERATURE_C} °C`
}

export function offsetError(n: number): string | null {
  return isValidOffsetMs(n) ? null : `Use ${MIN_OFFSET_MS} to ${MAX_OFFSET_MS} ms`
}

export function ceilingError(n: number): string | null {
  return isValidCeilingM(n) ? null : `Use ${MIN_CEILING_M} to ${MAX_CEILING_M} m`
}

export function absorptionError(n: number): string | null {
  return isValidAbsorption(n) ? null : `Use ${MIN_ABSORPTION} to ${MAX_ABSORPTION}`
}
