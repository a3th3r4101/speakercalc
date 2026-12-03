import { useEffect } from 'react'
import { Check, Pause, Play, RotateCcw, Waves } from 'lucide-react'
import { listenerReport } from '../state/report'
import { SLOWDOWNS, type PlaybackAction, type PlaybackState } from '../state/playback'
import type { RoomState } from '../state/room'
import { displayName, formatM, formatMs } from './format'

interface Props {
  state: RoomState
  playback: PlaybackState
  playbackDispatch: (a: PlaybackAction) => void
  /** When the last front has crossed the room, ms. */
  endMs: number
  /** The height the rings are shown at, m. */
  planeHeightM: number
}

/** Play, pause and scrub the sound spreading through the room, and see when it reaches the listener. */
export function SoundTravel({ state, playback, playbackDispatch, endMs, planeHeightM }: Props) {
  const { playing, slowdown } = playback
  const timeMs = Math.min(playback.timeMs, endMs)

  // Advance the clock once per screen frame while playing.
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      playbackDispatch({ type: 'tick', realMs: now - last, endMs })
      last = now
      frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, endMs, playbackDispatch])

  const report = state.activeListenerId ? listenerReport(state, state.activeListenerId) : null
  const arrivals = report
    ? report.rows
        .filter((r) => r.arrivalMs !== null)
        .sort((a, b) => a.arrivalMs! - b.arrivalMs!)
    : []

  return (
    <section className="sound-travel" aria-label="Sound travel">
      <div className="sound-travel-head">
        <h3>
          <Waves size={18} aria-hidden="true" /> Sound travel
        </h3>
        <div className="sound-travel-buttons">
          {playing ? (
            <button type="button" className="button" onClick={() => playbackDispatch({ type: 'pause' })}>
              <Pause size={16} aria-hidden="true" /> Pause
            </button>
          ) : (
            <button
              type="button"
              className="button primary"
              disabled={endMs <= 0}
              onClick={() => playbackDispatch({ type: 'play', endMs })}
            >
              <Play size={16} aria-hidden="true" /> Play
            </button>
          )}
          <button type="button" className="button" onClick={() => playbackDispatch({ type: 'restart' })}>
            <RotateCcw size={16} aria-hidden="true" /> Back to 0 ms
          </button>
          <label className="slowdown">
            Slow motion
            <select
              value={slowdown}
              onChange={(e) => playbackDispatch({ type: 'setSlowdown', slowdown: Number(e.target.value) })}
            >
              {SLOWDOWNS.map((n) => (
                <option key={n} value={n}>
                  {n}× slower
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <div className="sound-travel-time">
        <label htmlFor="sound-time">
          Time: <strong>{formatMs(timeMs)}</strong>
        </label>
        <input
          id="sound-time"
          type="range"
          min={0}
          max={Math.max(endMs, 0.1)}
          step={0.1}
          value={timeMs}
          disabled={endMs <= 0}
          onChange={(e) => playbackDispatch({ type: 'seek', timeMs: Number(e.target.value), endMs })}
        />
      </div>
      {endMs <= 0 ? (
        <p className="hint">Add a speaker with a model and power to see its sound travel.</p>
      ) : (
        <p className="hint">
          Each ring is a speaker’s direct sound where it passes {formatM(planeHeightM)} above the floor
          {report ? ` (${displayName(report.listener.name)}’s ears)` : ''}. Solid: main, dashed: delay; fainter means
          quieter, including off-aim. Delay speakers start after their delay. Wall reflections are not modelled, so
          the sound stops at the walls.
        </p>
      )}
      {report && arrivals.length > 0 && (
        <ul className="arrival-list" aria-label={`Arrivals at ${displayName(report.listener.name)}`}>
          {arrivals.map((r) => {
            const reached = timeMs >= r.arrivalMs! - 1e-9
            return (
              <li key={r.speakerId} className={reached ? 'is-reached' : undefined}>
                <span>
                  {displayName(r.name)} ({r.role})
                </span>
                <span className="num">
                  {reached && <Check size={14} aria-label="reached" />} {formatMs(r.arrivalMs!)}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
