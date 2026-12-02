/**
 * Level at one listener from several speakers. Direct sound only: coverage
 * angles and reverberation (CLAUDE.md rules 4 and 6) are not added yet.
 */
import { combineLevelsDb, splAtDistanceDb } from './acoustics'
import { distance3d, type Point3 } from './geometry'

/** A total above this gets a hearing warning. (Rule 11) */
export const HEARING_WARNING_DB = 85

export interface SoundSource {
  id: string
  sensitivityDb: number
  powerW: number
  position: Point3
}

export interface SourceLevel {
  id: string
  /** True 3D distance from the speaker to the ear, in metres. */
  distanceM: number
  /** Level at the ear in dB, or null when the speaker has no output (0 W). (Rule 10) */
  splDb: number | null
}

export interface ListenerLevels {
  sources: SourceLevel[]
  /** Combined level of every speaker with output, or null if none has output. (Rule 5) */
  totalDb: number | null
}

export function listenerLevels(sources: readonly SoundSource[], ear: Point3): ListenerLevels {
  const rows = sources.map((s) => {
    const distanceM = distance3d(s.position, ear)
    const splDb = s.powerW > 0 ? splAtDistanceDb(s.sensitivityDb, s.powerW, distanceM) : null
    return { id: s.id, distanceM, splDb }
  })
  const heard = rows.flatMap((r) => (r.splDb === null ? [] : [r.splDb]))
  return { sources: rows, totalDb: heard.length > 0 ? combineLevelsDb(heard) : null }
}
