/** Error messages for number boxes. The rules themselves live in src/state. */
import { MAX_HEIGHT_M, MIN_HEIGHT_M, isValidHeightM } from '../state/room'

export function heightError(n: number): string | null {
  return isValidHeightM(n) ? null : `Use ${MIN_HEIGHT_M} to ${MAX_HEIGHT_M} m`
}
