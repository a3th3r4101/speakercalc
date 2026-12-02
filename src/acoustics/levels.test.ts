import { describe, expect, it } from 'vitest'
import data from './hand-calculations.json'
import { splAtDistanceDb } from './acoustics'
import { expected, handCase, tolerance } from './handCases'
import { effectivePowerW, listenerLevels, type SoundSource } from './levels'
import { roomConstantM2 } from './reverb'

/** Expected numbers come from hand-calculations.json, never typed in here. */
function localCase(id: string) {
  const c = data.cases.find((x) => x.id === id)
  if (!c) throw new Error(`No case "${id}"`)
  return c as unknown as { inputs: Record<string, number>; expected: Record<string, number | null> }
}

function expectedDb(id: string): number {
  const v = localCase(id).expected.splDb
  if (v === null || v === undefined) throw new Error(`Case "${id}" has no expected splDb yet`)
  return v
}

/** A speaker at ear height, the case's distance straight along x from the listener. */
function sourceFor(id: string): { source: SoundSource; ear: { x: number; y: number; z: number } } {
  const { sensitivityDb, powerW, distanceM } = localCase(id).inputs
  return {
    source: { id, sensitivityDb, powerW, position: { x: 2, y: 3, z: 1.7 } },
    ear: { x: 2 + distanceM, y: 3, z: 1.7 },
  }
}

describe('level at a listener', () => {
  it('matches exercises 1 and 2 when the speaker is at ear height', () => {
    for (const id of ['exercise-1', 'exercise-2']) {
      const { source, ear } = sourceFor(id)
      const r = listenerLevels([source], ear)
      expect(Math.abs((r.sources[0].splDb ?? Number.NaN) - expectedDb(id))).toBeLessThanOrEqual(data.tolerance.db)
      expect(Math.abs((r.totalDb ?? Number.NaN) - expectedDb(id))).toBeLessThanOrEqual(data.tolerance.db)
    }
  })

  it('uses the 3D distance, so a raised speaker is a little further away', () => {
    const { source, ear } = sourceFor('exercise-1')
    const raised = { ...source, position: { ...source.position, z: 1.7 + 6 } } // 6 up, 8 across: 10 m
    const r = listenerLevels([raised], ear)
    expect(r.sources[0].distanceM).toBeCloseTo(10, 9)
  })

  it('adds about 3 dB for a second identical speaker at the same distance', () => {
    const { source, ear } = sourceFor('exercise-1')
    const one = listenerLevels([source], ear).totalDb ?? Number.NaN
    const mirror = { ...source, id: 'b', position: { ...source.position, x: ear.x + (ear.x - source.position.x) } }
    const two = listenerLevels([source, mirror], ear).totalDb ?? Number.NaN
    expect(two - one).toBeCloseTo(3.01, 2)
  })

  it('leaves a 0 W speaker out of the total (no output)', () => {
    const { source, ear } = sourceFor('exercise-1')
    const silent = { ...source, id: 'silent', powerW: 0 }
    const r = listenerLevels([source, silent], ear)
    expect(r.sources[1].splDb).toBeNull()
    expect(r.totalDb).toBeCloseTo(r.sources[0].splDb ?? Number.NaN, 9)
  })

  it('has no total when no speaker has output', () => {
    const { source, ear } = sourceFor('exercise-1')
    expect(listenerLevels([], ear).totalDb).toBeNull()
    expect(listenerLevels([{ ...source, powerW: 0 }], ear).totalDb).toBeNull()
  })
})

describe('coverage at a listener (rule 4)', () => {
  const ex12 = { sensitivityDb: 97, powerW: 100, coverageHorizontalDeg: 90, coverageVerticalDeg: 60 }
  const at = { x: 0, y: 0, z: 1.7 }

  it('takes nothing off when the speaker is aimed straight at the listener', () => {
    const r = listenerLevels([{ id: 's', ...ex12, position: at, aimDeg: 0 }], { x: 0, y: 8, z: 1.7 })
    expect(r.sources[0].offAxisDb).toBeCloseTo(0, 9)
    expect(Math.abs(r.totalDb! - expected('exercise-1', 'splDb'))).toBeLessThanOrEqual(tolerance('db'))
  })

  it('takes off the hand-checked loss at the edge of coverage', () => {
    // Aim 45° away from a listener straight up +y: the edge of 90° coverage.
    const r = listenerLevels([{ id: 's', ...ex12, position: at, aimDeg: 45 }], { x: 0, y: 8, z: 1.7 })
    expect(r.sources[0].offAxisAngleDeg).toBeCloseTo(45, 9)
    expect(Math.abs(r.sources[0].offAxisDb - expected('coverage-edge', 'offAxisDb'))).toBeLessThanOrEqual(tolerance('db'))
    expect(r.sources[0].directDb! - r.sources[0].offAxisDb).toBeCloseTo(splAtDistanceDb(97, 100, 8), 9)
  })

  it('takes off the hand-checked loss directly behind', () => {
    const r = listenerLevels([{ id: 's', ...ex12, position: at, aimDeg: 180 }], { x: 0, y: 8, z: 1.7 })
    expect(Math.abs(r.sources[0].offAxisDb - expected('coverage-behind', 'offAxisDb'))).toBeLessThanOrEqual(tolerance('db'))
  })
})

describe('reverb at a listener (rule 6)', () => {
  it('matches the hand-checked direct plus reverberant level', () => {
    const id = 'direct-plus-reverb'
    const i = handCase(id).inputs
    const roomConstant = roomConstantM2({ widthM: i.widthM, lengthM: i.lengthM, heightM: i.heightM, absorption: i.absorption })
    const source: SoundSource = {
      id: 's',
      sensitivityDb: i.sensitivityDb,
      powerW: i.powerW,
      coverageHorizontalDeg: i.coverageHorizontalDeg,
      coverageVerticalDeg: i.coverageVerticalDeg,
      position: { x: 2, y: 3, z: 1.7 },
      aimDeg: 90, // pointing +x, straight at the listener
    }
    const r = listenerLevels([source], { x: 2 + i.distanceM, y: 3, z: 1.7 }, { roomConstantM2: roomConstant })
    expect(Math.abs(r.sources[0].reverbDb! - expected('reverb-level', 'reverbDb'))).toBeLessThanOrEqual(tolerance('db'))
    expect(Math.abs(r.totalDb! - expected(id, 'totalDb'))).toBeLessThanOrEqual(tolerance('db'))
  })

  it('adds nothing when reverb is off', () => {
    const { source, ear } = sourceFor('exercise-1')
    expect(listenerLevels([source], ear).sources[0].reverbDb).toBeNull()
  })

  it('gives a silent speaker no reverb either', () => {
    const s: SoundSource = { id: 's', sensitivityDb: 97, powerW: 0, coverageHorizontalDeg: 90, coverageVerticalDeg: 60, position: { x: 0, y: 0, z: 2 } }
    const r = listenerLevels([s], { x: 5, y: 5, z: 1.7 }, { roomConstantM2: 450 })
    expect(r.sources[0].reverbDb).toBeNull()
    expect(r.totalDb).toBeNull()
  })
})

describe('level trim', () => {
  const base: SoundSource = {
    id: 's',
    sensitivityDb: 97,
    powerW: 100,
    coverageHorizontalDeg: 90,
    coverageVerticalDeg: 60,
    position: { x: 0, y: 0, z: 1.7 },
    aimDeg: 0,
  }
  const ear = { x: 0, y: 8, z: 1.7 }

  it('raises the direct and reverberant level by exactly the trim', () => {
    const plain = listenerLevels([base], ear, { roomConstantM2: 450 }).sources[0]
    const up = listenerLevels([{ ...base, trimDb: 3 }], ear, { roomConstantM2: 450 }).sources[0]
    expect(up.directDb! - plain.directDb!).toBeCloseTo(3, 9)
    expect(up.reverbDb! - plain.reverbDb!).toBeCloseTo(3, 9)
  })

  it('is the same as driving the speaker with power × 10^(trim/10)', () => {
    for (const trimDb of [-12, -3, 0, 4.5]) {
      const trimmed = listenerLevels([{ ...base, trimDb }], ear, { roomConstantM2: 450 }).totalDb!
      const powered = listenerLevels([{ ...base, powerW: effectivePowerW(100, trimDb) }], ear, { roomConstantM2: 450 }).totalDb!
      expect(trimmed).toBeCloseTo(powered, 9)
    }
  })

  it('makes a 10 dB trim ten times the power', () => {
    expect(effectivePowerW(100, 10)).toBeCloseTo(1000, 9)
  })

  it('does nothing to a speaker with no output', () => {
    expect(listenerLevels([{ ...base, powerW: 0, trimDb: 6 }], ear).totalDb).toBeNull()
  })
})
