/**
 * Geometry helpers. Positions are in metres, measured from the room's
 * bottom-left corner when viewed from above.
 *
 * This file is the pattern for everything else in src/acoustics:
 * small pure functions, units in the doc comment, and a test file beside it.
 */

export interface Point {
  /** Metres across the room. */
  x: number
  /** Metres along the room. */
  y: number
}

/** Room floor size in metres. x runs 0..widthM, y runs 0..lengthM. */
export interface RoomSize {
  widthM: number
  lengthM: number
}

/** Straight-line distance between two points, in metres. */
export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/** The point moved to the nearest spot inside the room (walls included). */
export function clampToRoom(p: Point, room: RoomSize): Point {
  return {
    x: Math.min(Math.max(p.x, 0), room.widthM),
    y: Math.min(Math.max(p.y, 0), room.lengthM),
  }
}

/**
 * How the room is drawn: `pxPerM` pixels per metre, with `paddingPx` of
 * margin on every side for labels. SVG's y axis points down, so the room's
 * y = 0 (bottom wall) sits at the bottom of the drawing.
 */
export interface DrawingScale {
  pxPerM: number
  paddingPx: number
  roomLengthM: number
}

/**
 * The largest scale at which the whole room fits inside maxWidthPx by
 * maxHeightPx (padding included), so the room keeps its true proportions.
 */
export function fitScale(
  room: RoomSize,
  maxWidthPx: number,
  maxHeightPx: number,
  paddingPx: number,
): DrawingScale {
  const pxPerM = Math.min(
    (maxWidthPx - 2 * paddingPx) / room.widthM,
    (maxHeightPx - 2 * paddingPx) / room.lengthM,
  )
  return { pxPerM, paddingPx, roomLengthM: room.lengthM }
}

/** Room metres to SVG pixels (y flipped). */
export function roomToSvg(p: Point, s: DrawingScale): Point {
  return {
    x: s.paddingPx + p.x * s.pxPerM,
    y: s.paddingPx + (s.roomLengthM - p.y) * s.pxPerM,
  }
}

/** SVG pixels to room metres (y flipped). The inverse of roomToSvg. */
export function svgToRoom(p: Point, s: DrawingScale): Point {
  return {
    x: (p.x - s.paddingPx) / s.pxPerM,
    y: s.roomLengthM - (p.y - s.paddingPx) / s.pxPerM,
  }
}

/**
 * A grid spacing in metres (1, 2 or 5 × a power of ten) that draws about
 * `targetLines` lines across the longer side of the room.
 */
export function gridStepM(room: RoomSize, targetLines = 10): number {
  const rough = Math.max(room.widthM, room.lengthM) / targetLines
  const power = 10 ** Math.floor(Math.log10(rough))
  for (const nice of [1, 2, 5]) {
    if (nice * power >= rough) return nice * power
  }
  return 10 * power
}

/** A position in metres, with z = height above the floor. */
export interface Point3 extends Point {
  /** Metres above the floor. */
  z: number
}

/** Straight-line 3D distance between two points, in metres. (CLAUDE.md rule 3) */
export function distance3d(a: Point3, b: Point3): number {
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
}

/** A unit step on the floor plan in the direction of a compass bearing (0° = +y, 90° = +x). */
export function directionFromBearing(bearingDeg: number): Point {
  const rad = (bearingDeg * Math.PI) / 180
  return { x: Math.sin(rad), y: Math.cos(rad) }
}
