import { describe, expect, it } from 'vitest'
import example from '../../data/speakers.example.json'
import { MAX_FILE_BYTES, checkLibrary, parseLibrary } from './library'

const good = {
  id: 'ex-12',
  manufacturer: 'Example Audio',
  model: 'EX-12',
  description: '12 inch two-way',
  sensitivityDb: 97,
  powerContinuousW: 300,
  maxSplDb: 122,
  impedanceOhms: 8,
  coverageHorizontalDeg: 90,
  coverageVerticalDeg: 60,
}

function lib(...speakers: unknown[]) {
  return checkLibrary({ speakers })
}

describe('a good library', () => {
  it('loads every speaker in data/speakers.example.json', () => {
    const r = checkLibrary(example)
    expect(r.fileError).toBeNull()
    expect(r.problems).toEqual([])
    expect(r.models.map((m) => m.model)).toEqual(['EX-12', 'EX-15', 'EX-C4'])
  })

  it('keeps every field', () => {
    expect(lib(good).models).toEqual([good])
  })

  it('treats a missing description as empty', () => {
    const { description: _, ...noDescription } = good
    expect(lib(noDescription).models[0].description).toBe('')
  })
})

describe('bad speakers are skipped, good ones still load', () => {
  it('rejects a silly sensitivity and says which speaker, field and why', () => {
    const r = lib(good, { ...good, id: 'loud', model: 'Loud', sensitivityDb: 900 })
    expect(r.models.map((m) => m.id)).toEqual(['ex-12'])
    expect(r.problems).toEqual(['Speaker 2 (Loud): sensitivityDb is 900, must be 70 to 115 dB'])
  })

  it('reports a missing field', () => {
    const { powerContinuousW: _, ...noPower } = good
    expect(lib(noPower).problems).toEqual(['Speaker 1 (EX-12): powerContinuousW is missing'])
  })

  it('reports a number written as text', () => {
    expect(lib({ ...good, sensitivityDb: '97 dB' }).problems).toEqual([
      'Speaker 1 (EX-12): sensitivityDb must be a number, got "97 dB"',
    ])
  })

  it('reports every problem with one speaker, not just the first', () => {
    expect(lib({ ...good, impedanceOhms: 0, coverageVerticalDeg: 400 }).problems).toHaveLength(2)
  })

  it('rejects a blank id or model name', () => {
    expect(lib({ ...good, id: '  ' }).problems).toEqual(['Speaker 1 (EX-12): id must be text, got "  "'])
    expect(lib({ ...good, model: '' }).problems).toEqual(['Speaker 1 (ex-12): model must be text, got ""'])
  })

  it('rejects a second speaker with the same id', () => {
    const r = lib(good, { ...good, model: 'Copy' })
    expect(r.models).toHaveLength(1)
    expect(r.problems).toEqual(['Speaker 2 (Copy): id "ex-12" is used by an earlier speaker'])
  })

  it('rejects an entry that is not an object', () => {
    expect(lib(42).problems).toEqual(['Speaker 1: is not a speaker entry (expected { ... })'])
  })

  it('accepts values exactly on the limits', () => {
    const edge = { ...good, sensitivityDb: 70, powerContinuousW: 20000, coverageHorizontalDeg: 360 }
    expect(lib(edge).problems).toEqual([])
  })
})

describe('a broken file gives one clear message and no speakers', () => {
  it('is not JSON', () => {
    const r = parseLibrary('{ "speakers": [ oops ')
    expect(r.models).toEqual([])
    expect(r.fileError).toMatch(/^This file is not valid JSON/)
  })

  it('has no speakers list', () => {
    expect(parseLibrary('[1, 2, 3]').fileError).toMatch(/does not have a "speakers" list/)
    expect(parseLibrary('{"speaker": []}').fileError).toMatch(/does not have a "speakers" list/)
  })

  it('has an empty speakers list', () => {
    expect(parseLibrary('{"speakers": []}').fileError).toMatch(/empty/)
  })

  it('is too big', () => {
    expect(parseLibrary(' '.repeat(MAX_FILE_BYTES + 1)).fileError).toMatch(/too big/)
  })
})

describe('data/speakers.broken.example.json', () => {
  it('loads only its one good speaker and explains the rest', async () => {
    const broken = await import('../../data/speakers.broken.example.json')
    const r = checkLibrary(broken.default)
    expect(r.models.map((m) => m.model)).toEqual(['OK-8'])
    expect(r.problems).toEqual([
      'Speaker 2 (LOUD-900): sensitivityDb is 900, must be 70 to 115 dB',
      'Speaker 3 (NOPOWER): powerContinuousW is missing',
      'Speaker 4 (TEXT-1): sensitivityDb must be a number, got "97 dB"',
      'Speaker 4 (TEXT-1): impedanceOhms is 0, must be 2 to 32 Ω',
    ])
  })
})
