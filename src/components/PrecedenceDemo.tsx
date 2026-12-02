import { useEffect, useId, useRef, useState } from 'react'
import { Headphones, Pause, Play } from 'lucide-react'
import { MAX_DEMO_DELAY_MS, PrecedenceDemo as Engine } from '../audio/precedenceDemo'
import { formatMs } from './format'

interface Props {
  /** The room's precedence offset, offered as a preset. */
  offsetMs: number
}

/** What you should hear at this delay, for the hint under the sliders. */
function expectation(delayMs: number): string {
  if (delayMs < 1) return 'Same time: the click should sit in the middle of your head.'
  if (delayMs <= 30)
    return 'Precedence: one click, heard on the left (the main speaker), even though the right ear gets it too.'
  if (delayMs <= 40) return 'Edge: the click may start to split in two.'
  return 'Echo: two separate clicks, left then right.'
}

export function PrecedenceDemo({ offsetMs }: Props) {
  const engine = useRef<Engine | null>(null)
  const [playing, setPlaying] = useState(false)
  const [delayMs, setDelayMs] = useState(0)
  const [levelDb, setLevelDb] = useState(0)
  const delayId = useId()
  const levelId = useId()

  useEffect(() => {
    engine.current?.set(delayMs, levelDb)
  }, [delayMs, levelDb])

  // Stop the sound if the panel goes away.
  useEffect(() => () => engine.current?.stop(), [])

  function toggle() {
    if (!engine.current) engine.current = new Engine()
    if (engine.current.playing) {
      engine.current.stop()
      setPlaying(false)
    } else {
      engine.current.start(delayMs, levelDb)
      setPlaying(true)
    }
  }

  return (
    <section className="panel" aria-labelledby="demo-heading">
      <h2 id="demo-heading">
        <Headphones size={18} aria-hidden="true" /> Hear the precedence effect
      </h2>
      <p className="hint">
        Use headphones at a low volume. The left ear is the main speaker, the right ear is the delay speaker.
        Slide the delay slowly from 0 and listen for where the click seems to come from.
      </p>
      <button type="button" className="button primary" aria-pressed={playing} onClick={toggle}>
        {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
        {playing ? 'Stop' : 'Play'}
      </button>

      <div className="field">
        <label htmlFor={delayId}>Delay speaker delay: {formatMs(delayMs)}</label>
        <input
          id={delayId}
          type="range"
          min={0}
          max={MAX_DEMO_DELAY_MS}
          step={1}
          value={delayMs}
          onChange={(e) => setDelayMs(Number(e.target.value))}
        />
      </div>
      <div className="demo-presets">
        <button type="button" className="button" onClick={() => setDelayMs(0)}>
          0 ms
        </button>
        <button type="button" className="button" onClick={() => setDelayMs(offsetMs)}>
          Our offset ({formatMs(offsetMs)})
        </button>
        <button type="button" className="button" onClick={() => setDelayMs(60)}>
          60 ms
        </button>
      </div>

      <div className="field">
        <label htmlFor={levelId}>
          Delay speaker level: {levelDb > 0 ? '+' : ''}
          {levelDb} dB compared with the main
        </label>
        <input
          id={levelId}
          type="range"
          min={-20}
          max={10}
          step={1}
          value={levelDb}
          onChange={(e) => setLevelDb(Number(e.target.value))}
        />
      </div>

      <p className="demo-expect">{expectation(delayMs)}</p>
      <p className="hint">
        Try it at 15 ms with the delay speaker up to +6 dB louder: the click should still seem to come from the
        left. That is why a delay speaker can be the loudest sound a listener gets and still sound like the stage.
      </p>
    </section>
  )
}
