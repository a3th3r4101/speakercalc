/**
 * The loudness map: the combined direct level at ear height across the
 * whole room, on a grid. Uses listenerLevels, the same formula as the
 * listener positions.
 */
import type { RoomSize } from './geometry'
import { listenerLevels, type SoundSource } from './levels'

/** At most this many cells along the room's longer side. */
export const MAX_CELLS_LONG_SIDE = 60
/** Cells are never smaller than this, in metres. */
export const MIN_CELL_M = 0.25

/**
 * Lower edges of the colour bands, in dB. Band 0 is below the first edge,
 * the last band is at or above the last edge. 5 dB steps, with 85 dB (the
 * hearing warning) as an edge.
 */
export const BAND_EDGES_DB = [75, 80, 85, 90, 95, 100] as const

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
export function levelGrid(room: RoomSize, sources: readonly SoundSource[], earHeightM: number): LevelGrid {
  const shape = gridShape(room)
  const levels: (number | null)[] = []
  for (let r = 0; r < shape.rows; r++) {
    for (let c = 0; c < shape.cols; c++) {
      const ear = { x: (c + 0.5) * shape.cellWM, y: (r + 0.5) * shape.cellLM, z: earHeightM }
      levels.push(listenerLevels(sources, ear).totalDb)
    }
  }
  return { ...shape, levels }
}

/** Which colour band a level falls in: 0 (quietest) to BAND_EDGES_DB.length (loudest). */
export function bandIndex(levelDb: number): number {
  let band = 0
  for (const edge of BAND_EDGES_DB) if (levelDb >= edge) band++
  return band
}
