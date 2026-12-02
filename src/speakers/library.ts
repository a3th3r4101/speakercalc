/**
 * Speaker models (library entries) and checking an imported library file.
 * Pure functions only. The rules come from CLAUDE.md, "Speaker data".
 */

/** One speaker model from a manufacturer's spec sheet. */
export interface SpeakerModel {
  id: string
  manufacturer: string
  model: string
  description: string
  /** dB SPL at 1 m with 1 W. */
  sensitivityDb: number
  powerContinuousW: number
  maxSplDb: number
  impedanceOhms: number
  coverageHorizontalDeg: number
  coverageVerticalDeg: number
}

/** Largest library file we read, in bytes. */
export const MAX_FILE_BYTES = 1_000_000

type NumberField = Exclude<keyof SpeakerModel, 'id' | 'manufacturer' | 'model' | 'description'>

/** Allowed range and unit for every numeric field. */
export const FIELD_RANGES: Record<NumberField, { min: number; max: number; unit: string }> = {
  sensitivityDb: { min: 70, max: 115, unit: 'dB' },
  powerContinuousW: { min: 1, max: 20000, unit: 'W' },
  maxSplDb: { min: 80, max: 160, unit: 'dB' },
  impedanceOhms: { min: 2, max: 32, unit: 'Ω' },
  coverageHorizontalDeg: { min: 5, max: 360, unit: '°' },
  coverageVerticalDeg: { min: 5, max: 360, unit: '°' },
}

const REQUIRED_TEXT = ['id', 'manufacturer', 'model'] as const

export interface LibraryResult {
  /** Speakers that passed every check, in file order. */
  models: SpeakerModel[]
  /** One line per problem: which speaker, which field, why. */
  problems: string[]
  /** Set when the whole file could not be read. models is then empty. */
  fileError: string | null
}

function describeValue(v: unknown): string {
  return typeof v === 'string' ? `"${v}"` : JSON.stringify(v) ?? String(v)
}

/** Checks one entry. Returns the model, or the list of problems with it. */
function checkSpeaker(raw: unknown, label: string): SpeakerModel | string[] {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return [`${label}: is not a speaker entry (expected { ... })`]
  }
  const entry = raw as Record<string, unknown>
  const problems: string[] = []

  for (const key of REQUIRED_TEXT) {
    const v = entry[key]
    if (v === undefined) problems.push(`${label}: ${key} is missing`)
    else if (typeof v !== 'string' || v.trim() === '') problems.push(`${label}: ${key} must be text, got ${describeValue(v)}`)
  }
  if (entry.description !== undefined && typeof entry.description !== 'string') {
    problems.push(`${label}: description must be text, got ${describeValue(entry.description)}`)
  }

  for (const [key, range] of Object.entries(FIELD_RANGES)) {
    const v = entry[key]
    if (v === undefined) {
      problems.push(`${label}: ${key} is missing`)
    } else if (typeof v !== 'number' || !Number.isFinite(v)) {
      problems.push(`${label}: ${key} must be a number, got ${describeValue(v)}`)
    } else if (v < range.min || v > range.max) {
      problems.push(`${label}: ${key} is ${v}, must be ${range.min} to ${range.max} ${range.unit}`)
    }
  }

  if (problems.length > 0) return problems
  return {
    id: (entry.id as string).trim(),
    manufacturer: (entry.manufacturer as string).trim(),
    model: (entry.model as string).trim(),
    description: typeof entry.description === 'string' ? entry.description : '',
    sensitivityDb: entry.sensitivityDb as number,
    powerContinuousW: entry.powerContinuousW as number,
    maxSplDb: entry.maxSplDb as number,
    impedanceOhms: entry.impedanceOhms as number,
    coverageHorizontalDeg: entry.coverageHorizontalDeg as number,
    coverageVerticalDeg: entry.coverageVerticalDeg as number,
  }
}

/** Human label for entry i, using its model name or id when it has one. */
function labelFor(raw: unknown, i: number): string {
  const base = `Speaker ${i + 1}`
  if (typeof raw !== 'object' || raw === null) return base
  const { model, id } = raw as Record<string, unknown>
  const name = typeof model === 'string' && model.trim() ? model : typeof id === 'string' && id.trim() ? id : ''
  return name ? `${base} (${name})` : base
}

/** Checks parsed JSON in the format of data/speakers.example.json. */
export function checkLibrary(data: unknown): LibraryResult {
  const list =
    typeof data === 'object' && data !== null && !Array.isArray(data)
      ? (data as Record<string, unknown>).speakers
      : undefined
  if (!Array.isArray(list)) {
    return {
      models: [],
      problems: [],
      fileError: 'This file does not have a "speakers" list. It should look like data/speakers.example.json.',
    }
  }
  if (list.length === 0) {
    return { models: [], problems: [], fileError: 'The "speakers" list in this file is empty.' }
  }

  const models: SpeakerModel[] = []
  const problems: string[] = []
  const seen = new Set<string>()
  list.forEach((raw, i) => {
    const label = labelFor(raw, i)
    const result = checkSpeaker(raw, label)
    if (Array.isArray(result)) {
      problems.push(...result)
    } else if (seen.has(result.id)) {
      problems.push(`${label}: id "${result.id}" is used by an earlier speaker`)
    } else {
      seen.add(result.id)
      models.push(result)
    }
  })
  return { models, problems, fileError: null }
}

/** Parses and checks the text of a library file. Never throws. */
export function parseLibrary(text: string): LibraryResult {
  if (text.length > MAX_FILE_BYTES) {
    return { models: [], problems: [], fileError: 'This file is too big for a speaker library (over 1 MB).' }
  }
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e)
    return { models: [], problems: [], fileError: `This file is not valid JSON: ${detail}` }
  }
  return checkLibrary(data)
}

/** "Example Audio EX-12" */
export function modelName(m: SpeakerModel): string {
  return `${m.manufacturer} ${m.model}`
}
