/**
 * Turns the room state into the numbers the results panel shows. Pure: the
 * formulas themselves live in src/acoustics, this only connects state to them.
 */
import { MIN_DISTANCE_M } from '../acoustics/acoustics'
import { distance3d } from '../acoustics/geometry'
import { HEARING_WARNING_DB, listenerLevels, type SoundSource } from '../acoustics/levels'
import type { SpeakerModel } from '../speakers/library'
import { findModel, type Listener, type RoomState } from './room'

export interface SpeakerRow {
  speakerId: string
  name: string
  model: SpeakerModel | undefined
  powerW: number
  distanceM: number
  /** Distance used in the formula: under 1 m counts as 1 m. (Rule 10) */
  formulaDistanceM: number
  /** Level at the ear, or null when the speaker is not heard. */
  splDb: number | null
  status: 'ok' | 'no-output' | 'model-missing'
}

export interface ListenerReport {
  listener: Listener
  rows: SpeakerRow[]
  /** Combined level, or null when no speaker is heard. */
  totalDb: number | null
  /** True when the total is above 85 dB. (Rule 11) */
  tooLoud: boolean
}

export function listenerReport(state: RoomState, listenerId: string): ListenerReport | null {
  const listener = state.listeners.find((l) => l.id === listenerId)
  if (!listener) return null
  const ear = { x: listener.xM, y: listener.yM, z: listener.earHeightM }

  // Speakers whose model is missing cannot be calculated, so they are not sources.
  const sources: SoundSource[] = []
  for (const s of state.speakers) {
    const model = findModel(state, s.modelId)
    if (model) {
      sources.push({
        id: s.id,
        sensitivityDb: model.sensitivityDb,
        powerW: s.powerW,
        position: { x: s.xM, y: s.yM, z: s.heightM },
      })
    }
  }
  const levels = listenerLevels(sources, ear)

  const rows: SpeakerRow[] = state.speakers.map((s) => {
    const model = findModel(state, s.modelId)
    const level = levels.sources.find((l) => l.id === s.id)
    const distanceM = level?.distanceM ?? distance3d({ x: s.xM, y: s.yM, z: s.heightM }, ear)
    return {
      speakerId: s.id,
      name: s.name,
      model,
      powerW: s.powerW,
      distanceM,
      formulaDistanceM: Math.max(distanceM, MIN_DISTANCE_M),
      splDb: level?.splDb ?? null,
      status: !model ? 'model-missing' : s.powerW > 0 ? 'ok' : 'no-output',
    }
  })

  return {
    listener,
    rows,
    totalDb: levels.totalDb,
    tooLoud: levels.totalDb !== null && levels.totalDb > HEARING_WARNING_DB,
  }
}
