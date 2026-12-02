/** Error messages for number boxes. The rules themselves live in src/state. */
import {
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
