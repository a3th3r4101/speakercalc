import { describe, expect, it } from 'vitest'
import { LISTENER_BODY, SPEAKER_SIZE, listenerBody, speakerBoxCorners, speakerBoxFaces, speakerFootprint } from './bodies'
import { directionFromBearing, distance, distance3d } from './geometry'

describe('speaker box', () => {
  const centre = { x: 5, y: 4, z: 2.5 }

  it('is the fixed size, centred on the speaker point, whichever way it aims', () => {
    for (const aim of [0, 30, 90, 245]) {
      const c = speakerBoxCorners(centre, aim)
      expect(distance(c[0], c[1])).toBeCloseTo(SPEAKER_SIZE.widthM, 9)
      expect(distance(c[1], c[2])).toBeCloseTo(SPEAKER_SIZE.depthM, 9)
      expect(c[4].z - c[0].z).toBeCloseTo(SPEAKER_SIZE.heightM, 9)
      const mid = c.reduce((a, p) => ({ x: a.x + p.x / 8, y: a.y + p.y / 8, z: a.z + p.z / 8 }), { x: 0, y: 0, z: 0 })
      expect(distance3d(mid, centre)).toBeCloseTo(0, 9)
    }
  })

  it('has its front face toward the aim', () => {
    for (const aim of [0, 90, 200]) {
      const front = speakerBoxFaces(centre, aim).find((f) => f.front)!
      const d = directionFromBearing(aim)
      expect(front.outward.x).toBeCloseTo(d.x, 9)
      expect(front.outward.y).toBeCloseTo(d.y, 9)
      // The front face is the one nearer the way it aims.
      const fx = front.corners.reduce((a, p) => a + p.x, 0) / 4 - centre.x
      const fy = front.corners.reduce((a, p) => a + p.y, 0) / 4 - centre.y
      expect(fx * d.x + fy * d.y).toBeCloseTo(SPEAKER_SIZE.depthM / 2, 9)
    }
  })

  it('has six faces, each pointing away from the centre', () => {
    const faces = speakerBoxFaces(centre, 40)
    expect(faces).toHaveLength(6)
    for (const f of faces) {
      const m = f.corners.reduce((a, p) => ({ x: a.x + p.x / 4, y: a.y + p.y / 4, z: a.z + p.z / 4 }), { x: 0, y: 0, z: 0 })
      const out = (m.x - centre.x) * f.outward.x + (m.y - centre.y) * f.outward.y + (m.z - centre.z) * f.outward.z
      expect(out).toBeGreaterThan(0)
    }
  })

  it('has a floor-plan outline matching the bottom of the box', () => {
    const plan = speakerFootprint(centre, 30)
    const box = speakerBoxCorners(centre, 30).slice(0, 4)
    plan.forEach((p, i) => {
      expect(p.x).toBeCloseTo(box[i].x, 9)
      expect(p.y).toBeCloseTo(box[i].y, 9)
    })
  })
})

describe('listener body', () => {
  it('is half the shoulder width across, shoulders below the ears, head at the ears', () => {
    const b = listenerBody({ x: 1, y: 2, z: 1.7 })
    expect(b.radiusM).toBe(LISTENER_BODY.shoulderWidthM / 2)
    expect(b.shoulderM).toBeCloseTo(1.7 - LISTENER_BODY.shoulderDropM, 9)
    expect(b.head).toEqual({ x: 1, y: 2, z: 1.7 })
  })

  it('never puts the shoulders below the floor', () => {
    expect(listenerBody({ x: 0, y: 0, z: 0.1 }).shoulderM).toBe(0)
  })
})
