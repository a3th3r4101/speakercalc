import { useRef, useState, type ChangeEvent } from 'react'
import { Speaker, Upload } from 'lucide-react'
import { MAX_FILE_BYTES, modelName, parseLibrary } from '../speakers/library'
import type { RoomAction, RoomState } from '../state/room'
import { formatW } from './format'

interface Props {
  state: RoomState
  dispatch: (a: RoomAction) => void
}

interface ImportMessage {
  ok: boolean
  text: string
  problems: string[]
}

export function LibraryPanel({ state, dispatch }: Props) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<ImportMessage | null>(null)

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // so picking the same file again still triggers a change
    if (!file) return

    if (file.size > MAX_FILE_BYTES) {
      setMessage({ ok: false, text: `Could not load ${file.name}: it is over 1 MB. The library was not changed.`, problems: [] })
      return
    }
    let text: string
    try {
      text = await file.text()
    } catch {
      setMessage({ ok: false, text: `Could not read ${file.name}. The library was not changed.`, problems: [] })
      return
    }

    const result = parseLibrary(text)
    if (result.fileError) {
      setMessage({ ok: false, text: `Could not load ${file.name}. ${result.fileError} The library was not changed.`, problems: [] })
      return
    }
    if (result.models.length === 0) {
      setMessage({
        ok: false,
        text: `No speakers in ${file.name} could be loaded, so the library was not changed:`,
        problems: result.problems,
      })
      return
    }

    dispatch({ type: 'loadLibrary', models: result.models, source: file.name })
    const ids = new Set(result.models.map((m) => m.id))
    const orphans = state.speakers.filter((s) => !ids.has(s.modelId)).length
    const loaded = `Loaded ${result.models.length} speaker${result.models.length === 1 ? '' : 's'} from ${file.name}.`
    const orphanNote = orphans
      ? ` ${orphans} placed speaker${orphans === 1 ? ' uses a model' : 's use models'} not in this library; select ${orphans === 1 ? 'it' : 'each one'} to pick a new model.`
      : ''
    const skipped = result.problems.length ? ' Some entries were skipped:' : ''
    setMessage({ ok: true, text: loaded + orphanNote + skipped, problems: result.problems })
  }

  return (
    <section className="panel" aria-labelledby="library-heading">
      <h2 id="library-heading">Speaker library</h2>
      <p className="hint">{state.librarySource}</p>
      <ul className="library">
        {state.library.map((m) => {
          const active = m.id === state.activeModelId
          return (
            <li key={m.id}>
              <button
                type="button"
                className={`library-item${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => dispatch({ type: 'chooseModel', id: m.id })}
              >
                <Speaker size={20} aria-hidden="true" />
                <span>
                  <strong>{modelName(m)}</strong>
                  {m.description && <span className="library-desc">{m.description}</span>}
                  <span className="library-desc">
                    {m.sensitivityDb} dB, {formatW(m.powerContinuousW)}, {m.coverageHorizontalDeg}° × {m.coverageVerticalDeg}°
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="hint">Pick a model, then press “Add speaker”.</p>

      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleFile}
      />
      <button type="button" className="button" onClick={() => fileInput.current?.click()}>
        <Upload size={16} aria-hidden="true" /> Import speaker data
      </button>

      {message && (
        <div className={`import-message${message.ok ? '' : ' is-error'}`} role="status">
          <p>{message.text}</p>
          {message.problems.length > 0 && (
            <ul>
              {message.problems.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
