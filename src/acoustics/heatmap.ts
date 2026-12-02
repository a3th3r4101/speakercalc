/**
 * The loudness map: the combined direct level at ear height across the
 * whole room, on a grid. Uses listenerLevels, the same formula as the
 * listener positions.
 */
import type { RoomSize } from './geometry'
import { listenerLevels, type LevelOptions, type SoundSource } from './levels'

/** At most this many cells along the room's longer side. */
export const MAX_CELLS_LONG_SIDE = 60
/** Cells are never smaller than this, in metres. */
export const MIN_CELL_M = 0.25

/** Width of each colour band: 3 dB, double or half the power. */
export const BAND_STEP_DB = 3
/** Seven bands, so six edges. */
export const BAND_COUNT = 7

export interface LevelGrid {
  cols: number
  rows: number
  /** Cell size across (x) and along (y), metres. */
  cellWM: number
  cellLM: number
  /** Level at each cell centre, row by row from y = 0; null where nothing is heard. */
  levels: (number | null)[]
}

/** Number of cells and their size so the grid fits the room exactly. */
export function gridShape(room: RoomSize): { cols: number; rows: number; cellWM: number; cellLM: number } {
  const target = Math.max(MIN_CELL_M, Math.max(room.widthM, room.lengthM) / MAX_CELLS_LONG_SIDE)
  const cols = Math.max(1, Math.round(room.widthM / target))
  const rows = Math.max(1, Math.round(room.lengthM / target))
  return { cols, rows, cellWM: room.widthM / cols, cellLM: room.lengthM / rows }
}

/** Combined level at every cell centre, at the given ear height. */
export function levelGrid(
  room: RoomSize,
  sources: readonly SoundSource[],
  earHeightM: number,
  options: LevelOptions = {},
): LevelGrid {
  const shape = gridShape(room)
  const levels: (number | null)[] = []
  for (let r = 0; r < shape.rows; r++) {
    for (let c = 0; c < shape.cols; c++) {
      const ear = { x: (c + 0.5) * shape.cellWM, y: (r + 0.5) * shape.cellLM, z: earHeightM }
      levels.push(listenerLevels(sources, ear, options).totalDb)
    }
  }
  return { ...shape, levels }
}

/**
 * Lower edges of the colour bands for this map, in dB: 3 dB steps on whole
 * multiples of 3, centred on the room's typical (median) level, so the map
 * shows how even the coverage is at any volume. Band 0 is below the first
 * edge; the last band is at or above the last edge.
 */
export function bandEdges(levels: readonly (number | null)[]): number[] {
  const heard = levels.filter((l): l is number => l !== null).sort((a, b) => a - b)
  const median = heard.length > 0 ? heard[Math.floor(heard.length / 2)] : 90
  const base = Math.round(median / BAND_STEP_DB) * BAND_STEP_DB
  const half = Math.floor((BAND_COUNT - 1) / 2)
  return Array.from({ length: BAND_COUNT - 1 }, (_, i) => base + (i - half) * BAND_STEP_DB)
}

/** Which colour band a level falls in: 0 (quietest) to edges.length (loudest). */
export function bandIndex(levelDb: number, edges: readonly number[]): number {
  let band = 0
  for (const edge of edges) if (levelDb >= edge) band++
  return band
}
