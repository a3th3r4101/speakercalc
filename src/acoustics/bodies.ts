/**
 * The space a speaker and a listener take up, for drawing only. Every
 * distance in the sums is still measured from the speaker's centre point to
 * the listener's ear.
 */
import { directionFromBearing, type Point, type Point3 } from './geometry'

/** One box size for every speaker model, metres. The speaker's point is the box centre. */
export const SPEAKER_SIZE = { widthM: 0.4, heightM: 0.6, depthM: 0.4 } as const

/** A listener: 0.5 m across the shoulders, shoulders 0.2 m below the ears, head at ear height. */
export const LISTENER_BODY = { shoulderWidthM: 0.5, shoulderDropM: 0.2, headRadiusM: 0.1 } as const

export interface BoxFace {
  corners: Point3[]
  /** The way the face points out of the box. */
  outward: Point3
  /** True for the face the speaker plays out of (toward its aim). */
  front: boolean
}

/**
 * The 8 corners of a speaker box centred on `centre`, its front facing
 * aimDeg. Bottom corners first: front-left, front-right, back-right,
 * back-left; then the top corners in the same order.
 */
export function speakerBoxCorners(centre: Point3, aimDeg: number): Point3[] {
  const f = directionFromBearing(aimDeg)
  const r = directionFromBearing(aimDeg + 90)
  const hd = SPEAKER_SIZE.depthM / 2
  const hw = SPEAKER_SIZE.widthM / 2
  const hh = SPEAKER_SIZE.heightM / 2
  const plan = [
    { fwd: hd, side: -hw },
    { fwd: hd, side: hw },
    { fwd: -hd, side: hw },
    { fwd: -hd, side: -hw },
  ].map(({ fwd, side }) => ({ x: centre.x + f.x * fwd + r.x * side, y: centre.y + f.y * fwd + r.y * side }))
  return [...plan.map((p) => ({ ...p, z: centre.z - hh })), ...plan.map((p) => ({ ...p, z: centre.z + hh }))]
}

/** The speaker box's floor-plan outline (4 corners), front edge first. */
export function speakerFootprint(centre: Point, aimDeg: number): Point[] {
  return speakerBoxCorners({ ...centre, z: 0 }, aimDeg)
    .slice(0, 4)
    .map(({ x, y }) => ({ x, y }))
}

/** The six faces of the speaker box. */
export function speakerBoxFaces(centre: Point3, aimDeg: number): BoxFace[] {
  const c = speakerBoxCorners(centre, aimDeg)
  const f = directionFromBearing(aimDeg)
  const r = directionFromBearing(aimDeg + 90)
  const face = (idx: number[], outward: Point3, front = false): BoxFace => ({ corners: idx.map((i) => c[i]), outward, front })
  return [
    face([0, 1, 5, 4], { x: f.x, y: f.y, z: 0 }, true),
    face([2, 3, 7, 6], { x: -f.x, y: -f.y, z: 0 }),
    face([1, 2, 6, 5], { x: r.x, y: r.y, z: 0 }),
    face([3, 0, 4, 7], { x: -r.x, y: -r.y, z: 0 }),
    face([4, 5, 6, 7], { x: 0, y: 0, z: 1 }),
    face([0, 1, 2, 3], { x: 0, y: 0, z: -1 }),
  ]
}

export interface ListenerBody {
  /** Radius of the body seen from above (half the shoulder width), metres. */
  radiusM: number
  /** Height of the shoulders, metres (never below the floor). */
  shoulderM: number
  /** Centre of the head: the ear point. */
  head: Point3
  headRadiusM: number
}

/** The body of a listener whose ears are at `ear`. */
export function listenerBody(ear: Point3): ListenerBody {
  return {
    radiusM: LISTENER_BODY.shoulderWidthM / 2,
    shoulderM: Math.max(0, ear.z - LISTENER_BODY.shoulderDropM),
    head: ear,
    headRadiusM: LISTENER_BODY.headRadiusM,
  }
}
