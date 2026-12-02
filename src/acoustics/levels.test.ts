import { describe, expect, it } from 'vitest'
import data from './hand-calculations.json'
import { listenerLevels, type SoundSource } from './levels'

/** Expected numbers come from hand-calculations.json, never typed in here. */
function handCase(id: string) {
  const c = data.cases.find((x) => x.id === id)
  if (!c) throw new Error(`No case "${id}"`)
  return c as unknown as { inputs: Record<string, number>; expected: Record<string, number | null> }
}

function expectedDb(id: string): number {
  const v = handCase(id).expected.splDb
  if (v === null || v === undefined) throw new Error(`Case "${id}" has no expected splDb yet`)
  return v
}

/** A speaker at ear height, the case's distance straight along x from the listener. */
function sourceFor(id: string): { source: SoundSource; ear: { x: number; y: number; z: number } } {
  const { sensitivityDb, powerW, distanceM } = handCase(id).inputs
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
