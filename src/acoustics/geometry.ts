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

// ---------------------------------------------------------------- 3D view
//
// An orthographic (no perspective) view of the room box. The room is turned
// about its vertical centre line by yawDeg, then tilted toward you by
// pitchDeg: pitch 90° looks straight down (the plan), pitch 0° looks
// straight in from the side. Lengths that face the screen keep their scale,
// so a 3 m pole is always 3 m of pixels when seen side on.

/** The room as a box: width (x), length (y) and ceiling height (z), metres. */
export interface Box3 {
  widthM: number
  lengthM: number
  heightM: number
}

export const DEFAULT_YAW_DEG = 25
export const DEFAULT_PITCH_DEG = 35
export const MIN_PITCH_DEG = 5
export const MAX_PITCH_DEG = 90

/** Pitch kept between MIN_PITCH_DEG (nearly side on) and MAX_PITCH_DEG (straight down). */
export function clampPitchDeg(pitchDeg: number): number {
  if (!Number.isFinite(pitchDeg)) return DEFAULT_PITCH_DEG
  return Math.min(Math.max(pitchDeg, MIN_PITCH_DEG), MAX_PITCH_DEG)
}

export interface View3d {
  yawDeg: number
  pitchDeg: number
  pxPerM: number
  /** Box centre, metres: the point the view turns about. */
  centre: Point3
  /** Where the box centre lands in the SVG, pixels. */
  originPx: Point
}

/** A point on screen, plus how far it is from you (bigger = further away), metres. */
export interface Projected extends Point {
  depthM: number
}

/** A vector in room metres turned into screen right (u), screen up (v) and depth, metres. */
function turn(d: Point3, yawDeg: number, pitchDeg: number): { u: number; v: number; depthM: number } {
  const yaw = (yawDeg * Math.PI) / 180
  const pitch = (pitchDeg * Math.PI) / 180
  const x1 = d.x * Math.cos(yaw) - d.y * Math.sin(yaw)
  const y1 = d.x * Math.sin(yaw) + d.y * Math.cos(yaw)
  return {
    u: x1,
    v: y1 * Math.sin(pitch) + d.z * Math.cos(pitch),
    depthM: y1 * Math.cos(pitch) - d.z * Math.sin(pitch),
  }
}

/** The 8 corners of the box: floor corners first (z = 0), then ceiling corners. */
export function boxCorners(box: Box3): Point3[] {
  const floor = [
    { x: 0, y: 0 },
    { x: box.widthM, y: 0 },
    { x: box.widthM, y: box.lengthM },
    { x: 0, y: box.lengthM },
  ]
  return [...floor.map((p) => ({ ...p, z: 0 })), ...floor.map((p) => ({ ...p, z: box.heightM }))]
}

/** The largest view of the whole box that fits widthPx × heightPx with padPx spare on every side. */
export function fitView3d(
  box: Box3,
  yawDeg: number,
  pitchDeg: number,
  widthPx: number,
  heightPx: number,
  padPx: number,
): View3d {
  const centre = { x: box.widthM / 2, y: box.lengthM / 2, z: box.heightM / 2 }
  const turned = boxCorners(box).map((c) =>
    turn({ x: c.x - centre.x, y: c.y - centre.y, z: c.z - centre.z }, yawDeg, pitchDeg),
  )
  const us = turned.map((t) => t.u)
  const vs = turned.map((t) => t.v)
  const spanU = Math.max(...us) - Math.min(...us)
  const spanV = Math.max(...vs) - Math.min(...vs)
  const pxPerM = Math.min((widthPx - 2 * padPx) / Math.max(spanU, 1e-9), (heightPx - 2 * padPx) / Math.max(spanV, 1e-9))
  // Centre the box's outline (not its middle point) in the drawing.
  const midU = (Math.max(...us) + Math.min(...us)) / 2
  const midV = (Math.max(...vs) + Math.min(...vs)) / 2
  return {
    yawDeg,
    pitchDeg,
    pxPerM,
    centre,
    originPx: { x: widthPx / 2 - midU * pxPerM, y: heightPx / 2 + midV * pxPerM },
  }
}

/** Room metres to SVG pixels in the 3D view (SVG y points down). */
export function roomToSvg3d(p: Point3, view: View3d): Projected {
  const t = turn(
    { x: p.x - view.centre.x, y: p.y - view.centre.y, z: p.z - view.centre.z },
    view.yawDeg,
    view.pitchDeg,
  )
  return { x: view.originPx.x + t.u * view.pxPerM, y: view.originPx.y - t.v * view.pxPerM, depthM: t.depthM }
}

/** How far a direction points away from you: positive = away, negative = toward you. */
export function depthOfDirection(d: Point3, view: Pick<View3d, 'yawDeg' | 'pitchDeg'>): number {
  return turn(d, view.yawDeg, view.pitchDeg).depthM
}

/**
 * Points on a level arc around a centre: from aim − coverage/2 to
 * aim + coverage/2, radiusM out, at the centre's height. For drawing a
 * speaker's horizontal coverage in 3D.
 */
export function arcPoints3d(centre: Point3, aimDeg: number, coverageDeg: number, radiusM: number, steps = 24): Point3[] {
  const half = Math.min(coverageDeg, 359.9) / 2
  const points: Point3[] = []
  for (let i = 0; i <= steps; i++) {
    const d = directionFromBearing(aimDeg - half + (2 * half * i) / steps)
    points.push({ x: centre.x + d.x * radiusM, y: centre.y + d.y * radiusM, z: centre.z })
  }
  return points
}

/**
 * A level circle of radiusM seen in the 3D view is an ellipse: full width
 * across, squashed top to bottom by sin(pitch). Its radii in pixels.
 */
export function levelCircleRadiiPx(radiusM: number, view: Pick<View3d, 'pitchDeg' | 'pxPerM'>): { rx: number; ry: number } {
  return { rx: radiusM * view.pxPerM, ry: radiusM * view.pxPerM * Math.sin((view.pitchDeg * Math.PI) / 180) }
}
