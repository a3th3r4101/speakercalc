import { describe, expect, it } from 'vitest'
import { clampToRoom, directionFromBearing, distance, distance3d, fitScale, gridStepM, roomToSvg, svgToRoom } from './geometry'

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
