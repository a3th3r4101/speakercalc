import { describe, expect, it } from 'vitest'
import { combineLevelsDb, splAtDistanceDb } from './acoustics'
import { distance3d } from './geometry'
import { expected, handCase, tolerance } from './handCases'
import { directivityQ, powerLevelDb, reverbLevelDb, roomConstantM2, rt60S, type RoomBox } from './reverb'

function box(id: string): RoomBox {
  const { widthM, lengthM, heightM, absorption } = handCase(id).inputs
  return { widthM, lengthM, heightM, absorption }
}

function reverbFor(id: string): number {
  const i = handCase(id).inputs
  const q = directivityQ(i.coverageHorizontalDeg, i.coverageVerticalDeg)
  return reverbLevelDb(powerLevelDb(i.sensitivityDb, i.powerW, q), roomConstantM2(box(id)))
}

describe('Sabine reverb (rule 6)', () => {
  it('matches the hand-checked RT60', () => {
    expect(Math.abs(rt60S(box('sabine-rt60')) - expected('sabine-rt60', 'rt60S'))).toBeLessThanOrEqual(tolerance('s'))
  })

  it('matches the hand-checked reverberant level', () => {
    expect(Math.abs(reverbFor('reverb-level') - expected('reverb-level', 'reverbDb'))).toBeLessThanOrEqual(
      tolerance('db'),
    )
  })

  it('matches the hand-checked direct plus reverberant level', () => {
    const id = 'direct-plus-reverb'
    const i = handCase(id).inputs
    const total = combineLevelsDb([splAtDistanceDb(i.sensitivityDb, i.powerW, i.distanceM), reverbFor(id)])
    expect(Math.abs(total - expected(id, 'totalDb'))).toBeLessThanOrEqual(tolerance('db'))
  })

  it('gets less reverberant with more absorption', () => {
    const room = { widthM: 20, lengthM: 30, heightM: 6, absorption: 0.2 }
    expect(rt60S({ ...room, absorption: 0.4 })).toBeLessThan(rt60S(room))
    expect(roomConstantM2({ ...room, absorption: 0.4 })).toBeGreaterThan(roomConstantM2(room))
  })

  it('gives a wider speaker a lower Q, and caps coverage at 180° so Q never falls below 2', () => {
    expect(directivityQ(120, 90)).toBeLessThan(directivityQ(60, 40))
    expect(directivityQ(180, 180)).toBeCloseTo(2, 9)
    expect(directivityQ(360, 360)).toBeCloseTo(2, 9)
  })
})

describe('3D distance case (rule 3)', () => {
  it('matches the hand-checked distance', () => {
    const i = handCase('distance-3d').inputs
    const d = distance3d(
      { x: i.speakerXM, y: i.speakerYM, z: i.speakerHeightM },
      { x: i.listenerXM, y: i.listenerYM, z: i.earHeightM },
    )
    expect(Math.abs(d - expected('distance-3d', 'distanceM'))).toBeLessThanOrEqual(tolerance('m'))
  })
})
