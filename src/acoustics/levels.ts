/**
 * Level at one listener from several speakers: direct sound with
 * horizontal coverage (rule 4), plus optional Sabine reverb (rule 6), each
 * raised or lowered by the speaker's level trim.
 */
import { combineLevelsDb, powerForIncreaseW, splAtDistanceDb } from './acoustics'
import { offAxisAngleDeg, offAxisDb } from './coverage'
import { distance3d, type Point3 } from './geometry'
import { directivityQ, powerLevelDb, reverbLevelDb } from './reverb'

/** A total above this gets a hearing warning. (Rule 11) */
export const HEARING_WARNING_DB = 85

export interface SoundSource {
  id: string
  sensitivityDb: number
  powerW: number
  position: Point3
  /** Compass aim, degrees. With coverageHorizontalDeg, applies the off-axis loss. */
  aimDeg?: number
  coverageHorizontalDeg?: number
  /** Needed, with the horizontal coverage, for the directivity Q in the reverb sum. */
  coverageVerticalDeg?: number
  /**
   * Level trim in dB (a fader on the processor), added to both the direct and
   * reverberant level. Same as driving the speaker with power × 10^(trim/10).
   */
  trimDb?: number
}

/** The power a speaker is really driven with once its trim is applied, W. */
export function effectivePowerW(powerW: number, trimDb: number): number {
  return powerForIncreaseW(powerW, trimDb)
}

export interface LevelOptions {
  /** Room constant R in m². When set, each speaker's reverberant level is added. */
  roomConstantM2?: number
}

export interface SourceLevel {
  id: string
  /** True 3D distance from the speaker to the ear, in metres. */
  distanceM: number
  /** Horizontal angle off the speaker's aim, degrees (0 when coverage is not used). */
  offAxisAngleDeg: number
  /** Off-axis loss in dB (0 when coverage is not used). */
  offAxisDb: number
  /** Direct level at the ear, or null when the speaker has no output (0 W). */
  directDb: number | null
  /** This speaker's reverberant level, or null when reverb is off or it has no output. */
  reverbDb: number | null
  /** Direct and reverberant combined, or null when the speaker has no output. */
  splDb: number | null
}

export interface ListenerLevels {
  sources: SourceLevel[]
  /** Combined level of every speaker with output, or null if none has output. (Rule 5) */
  totalDb: number | null
}

/** One speaker's reverberant level in the room, or null if it cannot be worked out. */
export function sourceReverbDb(s: SoundSource, roomConstantM2: number): number | null {
  if (s.powerW <= 0 || s.coverageHorizontalDeg === undefined || s.coverageVerticalDeg === undefined) return null
  const q = directivityQ(s.coverageHorizontalDeg, s.coverageVerticalDeg)
  return reverbLevelDb(powerLevelDb(s.sensitivityDb, s.powerW, q), roomConstantM2) + (s.trimDb ?? 0)
}

export function listenerLevels(
  sources: readonly SoundSource[],
  ear: Point3,
  options: LevelOptions = {},
): ListenerLevels {
  const rows = sources.map((s): SourceLevel => {
    const distanceM = distance3d(s.position, ear)
    const useCoverage = s.aimDeg !== undefined && s.coverageHorizontalDeg !== undefined
    const angle = useCoverage ? offAxisAngleDeg(s.position, s.aimDeg!, ear) : 0
    const loss = useCoverage ? offAxisDb(angle, s.coverageHorizontalDeg!) : 0
    if (s.powerW <= 0) {
      return { id: s.id, distanceM, offAxisAngleDeg: angle, offAxisDb: loss, directDb: null, reverbDb: null, splDb: null }
    }
    const directDb = splAtDistanceDb(s.sensitivityDb, s.powerW, distanceM) + loss + (s.trimDb ?? 0)
    const reverbDb = options.roomConstantM2 === undefined ? null : sourceReverbDb(s, options.roomConstantM2)
    const splDb = reverbDb === null ? directDb : combineLevelsDb([directDb, reverbDb])
    return { id: s.id, distanceM, offAxisAngleDeg: angle, offAxisDb: loss, directDb, reverbDb, splDb }
  })
  const heard = rows.flatMap((r) => (r.splDb === null ? [] : [r.splDb]))
  return { sources: rows, totalDb: heard.length > 0 ? combineLevelsDb(heard) : null }
}
