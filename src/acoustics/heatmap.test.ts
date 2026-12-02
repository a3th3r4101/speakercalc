import { describe, expect, it } from 'vitest'
import { dbToAmplitude } from './acoustics'
import { BAND_EDGES_DB, bandIndex, gridShape, levelGrid } from './heatmap'
import { listenerLevels, type SoundSource } from './levels'

const room = { widthM: 20, lengthM: 12 }
const source: SoundSource = { id: 's', sensitivityDb: 97, powerW: 100, position: { x: 2, y: 6, z: 1.7 } }

describe('grid shape', () => {
  it('fits the room exactly, with at most 60 cells on the long side', () => {
    const g = gridShape(room)
    expect(g.cols).toBe(60)
    expect(g.cols * g.cellWM).toBeCloseTo(20, 9)
    expect(g.rows * g.cellLM).toBeCloseTo(12, 9)
  })

  it('never uses cells smaller than 0.25 m', () => {
    const g = gridShape({ widthM: 5, lengthM: 3 })
    expect(g.cellWM).toBeGreaterThanOrEqual(0.25 - 1e-9)
    expect(g.cols).toBe(20)
  })
})

describe('level grid', () => {
  it('gives each cell the same level as a listener standing at its centre', () => {
    const g = levelGrid(room, [source], 1.7)
    const r = 3
    const c = 10
    const centre = { x: (c + 0.5) * g.cellWM, y: (r + 0.5) * g.cellLM, z: 1.7 }
    expect(g.levels[r * g.cols + c]).toBeCloseTo(listenerLevels([source], centre).totalDb!, 9)
  })

  it('is louder near the speaker than far from it', () => {
    const g = levelGrid(room, [source], 1.7)
    const row = Math.floor(6 / g.cellLM)
    expect(g.levels[row * g.cols + 4]!).toBeGreaterThan(g.levels[row * g.cols + 55]!)
  })

  it('is empty (null) everywhere when nothing has output', () => {
    const g = levelGrid(room, [{ ...source, powerW: 0 }], 1.7)
    expect(g.levels.every((l) => l === null)).toBe(true)
  })
})

describe('colour bands', () => {
  it('puts each level in a 5 dB band, with 85 dB as an edge', () => {
    expect(bandIndex(60)).toBe(0)
    expect(bandIndex(84.9)).toBe(2)
    expect(bandIndex(85)).toBe(3)
    expect(bandIndex(120)).toBe(BAND_EDGES_DB.length)
  })
})

describe('dB to amplitude', () => {
  it('is 1 at 0 dB, about 2 at +6 dB, and 0.1 at -20 dB', () => {
    expect(dbToAmplitude(0)).toBe(1)
    expect(dbToAmplitude(6)).toBeCloseTo(2, 1)
    expect(dbToAmplitude(-20)).toBeCloseTo(0.1, 9)
  })
})
