import { describe, expect, it } from 'vitest'
import {
  arcPoints3d,
  levelCircleRadiiPx,
  boxCorners,
  clampPitchDeg,
  clampToRoom,
  depthOfDirection,
  directionFromBearing,
  distance,
  distance3d,
  fitScale,
  fitView3d,
  gridStepM,
  roomToSvg,
  roomToSvg3d,
  svgToRoom,
  MAX_PITCH_DEG,
  MIN_PITCH_DEG,
} from './geometry'

describe('distance', () => {
  it('is 5 m across a 3 m by 4 m right triangle', () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBeCloseTo(5, 6)
  })

  it('is 0 m from a point to itself', () => {
    expect(distance({ x: 2, y: 7 }, { x: 2, y: 7 })).toBe(0)
  })

  it('is the same in both directions', () => {
    const a = { x: 1, y: 1 }
    const b = { x: 6, y: 13 }
    expect(distance(a, b)).toBeCloseTo(distance(b, a), 6)
  })
})

describe('clampToRoom', () => {
  const room = { widthM: 20, lengthM: 12 }

  it('leaves a point inside the room where it is', () => {
    expect(clampToRoom({ x: 5, y: 6 }, room)).toEqual({ x: 5, y: 6 })
  })

  it('pulls a point outside the room back to the nearest wall', () => {
    expect(clampToRoom({ x: -3, y: 15 }, room)).toEqual({ x: 0, y: 12 })
    expect(clampToRoom({ x: 25, y: -1 }, room)).toEqual({ x: 20, y: 0 })
  })
})

describe('drawing scale', () => {
  const room = { widthM: 20, lengthM: 12 }

  it('fits the room by its tighter side and keeps proportions', () => {
    // 20 m into 800 - 80 px = 36 px/m; 12 m into 600 - 80 px = 43.3 px/m.
    expect(fitScale(room, 800, 600, 40).pxPerM).toBeCloseTo(36, 6)
  })

  it('draws the bottom-left corner of the room at the bottom-left of the drawing', () => {
    const s = fitScale(room, 800, 600, 40)
    expect(roomToSvg({ x: 0, y: 0 }, s)).toEqual({ x: 40, y: 40 + 12 * 36 })
    expect(roomToSvg({ x: 20, y: 12 }, s)).toEqual({ x: 40 + 20 * 36, y: 40 })
  })

  it('converts pixels back to the same metres', () => {
    const s = fitScale(room, 800, 600, 40)
    const p = { x: 7.25, y: 3.5 }
    const back = svgToRoom(roomToSvg(p, s), s)
    expect(back.x).toBeCloseTo(p.x, 9)
    expect(back.y).toBeCloseTo(p.y, 9)
  })
})

describe('gridStepM', () => {
  it('uses 2 m for a 20 m room', () => {
    expect(gridStepM({ widthM: 20, lengthM: 12 })).toBe(2)
  })

  it('uses 1 m for a 10 m room and 10 m for a 100 m field', () => {
    expect(gridStepM({ widthM: 8, lengthM: 10 })).toBe(1)
    expect(gridStepM({ widthM: 60, lengthM: 100 })).toBe(10)
  })

  it('uses 5 m for a 40 m hall', () => {
    expect(gridStepM({ widthM: 25, lengthM: 40 })).toBe(5)
  })
})

describe('distance3d', () => {
  it('is 13 m across a 3, 4, 12 box', () => {
    expect(distance3d({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 12 })).toBeCloseTo(13, 9)
  })

  it('equals the flat distance when both points are at the same height', () => {
    const a = { x: 1, y: 2, z: 1.7 }
    const b = { x: 7, y: 10, z: 1.7 }
    expect(distance3d(a, b)).toBeCloseTo(distance(a, b), 9)
  })
})

describe('directionFromBearing', () => {
  it('points +y at 0° and +x at 90°', () => {
    const north = directionFromBearing(0)
    const east = directionFromBearing(90)
    expect(north.x).toBeCloseTo(0, 9)
    expect(north.y).toBeCloseTo(1, 9)
    expect(east.x).toBeCloseTo(1, 9)
    expect(east.y).toBeCloseTo(0, 9)
  })
})

describe('3D view', () => {
  const box = { widthM: 20, lengthM: 12, heightM: 5 }
  const px = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

  it('looking straight down matches the plan: x right, y up, height hidden', () => {
    const v = fitView3d(box, 0, 90, 800, 560, 48)
    const origin = roomToSvg3d({ x: 0, y: 0, z: 0 }, v)
    const right = roomToSvg3d({ x: 4, y: 0, z: 0 }, v)
    const along = roomToSvg3d({ x: 0, y: 3, z: 0 }, v)
    const raised = roomToSvg3d({ x: 0, y: 0, z: 5 }, v)
    expect(right.x - origin.x).toBeCloseTo(4 * v.pxPerM, 9)
    expect(right.y).toBeCloseTo(origin.y, 9)
    expect(origin.y - along.y).toBeCloseTo(3 * v.pxPerM, 9)
    expect(px(raised, origin)).toBeCloseTo(0, 9)
    // Same scale as the plan drawing.
    expect(v.pxPerM).toBeCloseTo(fitScale(box, 800, 560, 48).pxPerM, 9)
  })

  it('seen side on, a pole keeps its true height in pixels and points up the screen', () => {
    const v = fitView3d(box, 0, 0, 800, 560, 48)
    const foot = roomToSvg3d({ x: 5, y: 6, z: 0 }, v)
    const top = roomToSvg3d({ x: 5, y: 6, z: 2.5 }, v)
    expect(foot.y - top.y).toBeCloseTo(2.5 * v.pxPerM, 9)
    expect(top.x).toBeCloseTo(foot.x, 9)
  })

  it('shortens a vertical line by cos(pitch), whichever way the room is turned', () => {
    for (const yaw of [0, 25, 90, 200]) {
      const v = fitView3d(box, yaw, 35, 800, 560, 48)
      const a = roomToSvg3d({ x: 3, y: 3, z: 0 }, v)
      const b = roomToSvg3d({ x: 3, y: 3, z: 4 }, v)
      expect(px(a, b)).toBeCloseTo(4 * Math.cos((35 * Math.PI) / 180) * v.pxPerM, 9)
    }
  })

  it('fits every corner inside the drawing, touching the padding', () => {
    for (const [yaw, pitch] of [[25, 35], [-60, 10], [135, 70], [0, 90]]) {
      const v = fitView3d(box, yaw, pitch, 800, 560, 48)
      const pts = boxCorners(box).map((c) => roomToSvg3d(c, v))
      const xs = pts.map((p) => p.x)
      const ys = pts.map((p) => p.y)
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(48 - 1e-6)
      expect(Math.max(...xs)).toBeLessThanOrEqual(752 + 1e-6)
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(48 - 1e-6)
      expect(Math.max(...ys)).toBeLessThanOrEqual(512 + 1e-6)
      const touches = Math.min(...xs) - 48 < 1e-6 || Math.min(...ys) - 48 < 1e-6
      expect(touches).toBe(true)
    }
  })

  it('in the default view, the origin corner is nearest and the far corner furthest', () => {
    const v = fitView3d(box, 25, 35, 800, 560, 48)
    const depths = boxCorners(box).slice(0, 4).map((c) => roomToSvg3d(c, v).depthM)
    expect(depths[0]).toBe(Math.min(...depths))
    expect(depths[2]).toBe(Math.max(...depths))
    expect(depthOfDirection({ x: 0, y: 1, z: 0 }, v)).toBeGreaterThan(0)
    expect(depthOfDirection({ x: 0, y: -1, z: 0 }, v)).toBeLessThan(0)
  })

  it('keeps pitch between side on and straight down', () => {
    expect(clampPitchDeg(120)).toBe(MAX_PITCH_DEG)
    expect(clampPitchDeg(-5)).toBe(MIN_PITCH_DEG)
    expect(clampPitchDeg(40)).toBe(40)
    expect(Number.isFinite(clampPitchDeg(Number.NaN))).toBe(true)
  })

  it('draws a coverage arc at the speaker height, the right radius and width', () => {
    const c = { x: 5, y: 5, z: 2.5 }
    const pts = arcPoints3d(c, 90, 60, 2)
    expect(pts.every((p) => p.z === 2.5)).toBe(true)
    expect(pts.every((p) => Math.abs(distance3d(p, c) - 2) < 1e-9)).toBe(true)
    // Ends at 60° and 120°: both 1 m either side of the y line through the centre.
    expect(pts[0].y - c.y).toBeCloseTo(1, 9)
    expect(pts[pts.length - 1].y - c.y).toBeCloseTo(-1, 9)
  })
})

describe('level circles in the 3D view', () => {
  it('match the projected points of a real circle', () => {
    const box = { widthM: 20, lengthM: 12, heightM: 5 }
    const v = fitView3d(box, 40, 30, 800, 560, 48)
    const c = { x: 6, y: 5, z: 1 }
    const { rx, ry } = levelCircleRadiiPx(2, v)
    const centre = roomToSvg3d(c, v)
    const pts = Array.from({ length: 72 }, (_, i) => {
      const d = directionFromBearing(i * 5)
      return roomToSvg3d({ x: c.x + 2 * d.x, y: c.y + 2 * d.y, z: c.z }, v)
    })
    expect(Math.max(...pts.map((p) => Math.abs(p.x - centre.x)))).toBeCloseTo(rx, 1)
    expect(Math.max(...pts.map((p) => Math.abs(p.y - centre.y)))).toBeCloseTo(ry, 1)
  })
})
