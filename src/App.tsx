import { useMemo, useReducer, useState } from 'react'
import { Box, Layers, Map as MapIcon, Plus, Printer, RotateCcw, Ruler, Speaker, UserPlus } from 'lucide-react'
import { LibraryPanel } from './components/LibraryPanel'
import { LinkGroupsPanel } from './components/LinkGroupsPanel'
import { NumberField } from './components/NumberField'
import { DelayPanel } from './components/DelayPanel'
import { PrecedenceDemo } from './components/PrecedenceDemo'
import { ResultsPanel } from './components/ResultsPanel'
import { Room3dView } from './components/Room3dView'
import { RoomView } from './components/RoomView'
import { SelectedListener } from './components/SelectedListener'
import { SelectedSpeaker } from './components/SelectedSpeaker'
import { absorptionError, ceilingError, offsetError, temperatureError } from './components/validation'
import { SoundTravel } from './components/SoundTravel'
import { reverbSummary, soundPlaneHeightM, soundTravelEndMs } from './state/report'
import { initialPlaybackState, playbackReducer } from './state/playback'
import { WorkedSheet } from './print/WorkedSheet'
import { MAX_ROOM_M, MIN_ROOM_M, initialRoomState, isValidRoomSideM, roomReducer } from './state/room'
import { initialViewState, viewReducer } from './state/view'

function roomSideError(n: number): string | null {
  return isValidRoomSideM(n) ? null : `Use ${MIN_ROOM_M} to ${MAX_ROOM_M} m`
}

function App() {
  const [state, dispatch] = useReducer(roomReducer, initialRoomState)
  const [showMap, setShowMap] = useState(false)
  const [view, viewDispatch] = useReducer(viewReducer, initialViewState)
  const [playback, playbackDispatch] = useReducer(playbackReducer, initialPlaybackState)
  const planeHeightM = soundPlaneHeightM(state)
  const soundEndMs = soundTravelEndMs(state, planeHeightM)
  const soundTimeMs = playback.timeMs > 0 ? Math.min(playback.timeMs, soundEndMs) : null
  const selected = state.speakers.find((s) => s.id === state.selectedId)
  const selectedListener = state.listeners.find((l) => l.id === state.selectedId)

  // These only change with the room, so they are not redrawn on every frame of the sound travel animation.
  const sidebar = useMemo(
    () => (
      <aside className="sidebar">
        <LibraryPanel state={state} dispatch={dispatch} />
        {selectedListener ? (
          <SelectedListener listener={selectedListener} dispatch={dispatch} />
        ) : (
          <SelectedSpeaker state={state} speaker={selected} dispatch={dispatch} />
        )}
        <LinkGroupsPanel state={state} dispatch={dispatch} />
      </aside>
    ),
    [state, selected, selectedListener],
  )
  const resultsColumn = useMemo(
    () => (
      <div className="results-column">
        <ResultsPanel state={state} />
        <DelayPanel state={state} />
        <PrecedenceDemo offsetMs={state.offsetMs} />
      </div>
    ),
    [state],
  )
  const workedSheet = useMemo(() => <WorkedSheet state={state} />, [state])

  return (
    <>
    <div className="app">
      <header className="toolbar">
        <h1>
          <Speaker size={24} aria-hidden="true" /> Speaker Planner
        </h1>
        <div className="toolbar-actions">
          <button type="button" className="button primary" onClick={() => dispatch({ type: 'addSpeaker' })}>
            <Plus size={16} aria-hidden="true" /> Add speaker
          </button>
          <button type="button" className="button" onClick={() => dispatch({ type: 'addListener' })}>
            <UserPlus size={16} aria-hidden="true" /> Add listener
          </button>
          <button type="button" className="button" aria-pressed={showMap} onClick={() => setShowMap((v) => !v)}>
            <Layers size={16} aria-hidden="true" /> {showMap ? 'Hide' : 'Show'} loudness map
          </button>
          <button type="button" className="button" onClick={() => window.print()}>
            <Printer size={16} aria-hidden="true" /> Print worked sheet
          </button>
        </div>
      </header>

      <div className="layout">
        {sidebar}

        <section className="panel room-panel">
          <div className="room-head">
            <h2>
              <Ruler size={18} aria-hidden="true" /> Room
            </h2>
            <div className="field-row">
              <NumberField
                label="Width (m)"
                value={state.room.widthM}
                min={MIN_ROOM_M}
                max={MAX_ROOM_M}
                validate={roomSideError}
                onCommit={(widthM) => dispatch({ type: 'setRoomSize', widthM })}
              />
              <NumberField
                label="Length (m)"
                value={state.room.lengthM}
                min={MIN_ROOM_M}
                max={MAX_ROOM_M}
                validate={roomSideError}
                onCommit={(lengthM) => dispatch({ type: 'setRoomSize', lengthM })}
              />
              <NumberField
                label="Ceiling (m)"
                value={state.ceilingM}
                validate={ceilingError}
                onCommit={(ceilingM) => dispatch({ type: 'setCeiling', ceilingM })}
              />
              <NumberField
                label="Absorption"
                value={state.absorption}
                step={0.05}
                validate={absorptionError}
                onCommit={(absorption) => dispatch({ type: 'setAbsorption', absorption })}
              />
              <NumberField
                label="Air temp (°C)"
                value={state.temperatureC}
                validate={temperatureError}
                onCommit={(temperatureC) => dispatch({ type: 'setTemperature', temperatureC })}
              />
              <NumberField
                label="Offset (ms)"
                value={state.offsetMs}
                validate={offsetError}
                onCommit={(offsetMs) => dispatch({ type: 'setOffset', offsetMs })}
              />
            </div>
          </div>
          <div className="reverb-row">
            <label className="check">
              <input
                type="checkbox"
                checked={state.reverbOn}
                onChange={(e) => dispatch({ type: 'setReverb', on: e.target.checked })}
              />
              Include room reverb
            </label>
            <span className="hint">
              RT60 {reverbSummary(state).rt60S.toFixed(2)} s. Absorption: about 0.1 for a bare hall, 0.3 for a
              furnished room, 0.5 for a very dead one.
            </span>
          </div>
          <div className="view-switch" role="group" aria-label="Room view">
            <button
              type="button"
              className="button"
              aria-pressed={view.mode === 'plan'}
              onClick={() => viewDispatch({ type: 'setMode', mode: 'plan' })}
            >
              <MapIcon size={16} aria-hidden="true" /> Plan
            </button>
            <button
              type="button"
              className="button"
              aria-pressed={view.mode === '3d'}
              onClick={() => viewDispatch({ type: 'setMode', mode: '3d' })}
            >
              <Box size={16} aria-hidden="true" /> 3D
            </button>
            {view.mode === '3d' && (
              <button type="button" className="button" onClick={() => viewDispatch({ type: 'resetView' })}>
                <RotateCcw size={16} aria-hidden="true" /> Reset view
              </button>
            )}
          </div>
          {view.mode === 'plan' ? (
            <>
              <RoomView state={state} dispatch={dispatch} showMap={showMap} soundTimeMs={soundTimeMs} />
              <p className="hint">
                Drag a speaker (square: main, diamond: delay) or listener (circle) to move it. With one selected, arrow
                keys nudge it 0.1 m (Shift: 1 m) and Delete removes it. The faint outlines are the space each takes up, true size:
                a 0.4 × 0.4 m speaker box (thick edge = front) and 0.5 m of shoulders.
              </p>
            </>
          ) : (
            <>
              <Room3dView state={state} dispatch={dispatch} view={view} viewDispatch={viewDispatch} soundTimeMs={soundTimeMs} />
              <p className="hint">
                Drag the room, or use the arrow keys, to turn it (Shift turns further). Speakers stand on poles at their
                height and listeners at ear height; the dashed lines are the 3D distances used in the sums. Click a
                speaker or listener to select it. Move them in the plan or with the fields.
                {showMap && ' The loudness map shows in the plan.'}
              </p>
            </>
          )}
          <SoundTravel
            state={state}
            playback={playback}
            playbackDispatch={playbackDispatch}
            endMs={soundEndMs}
            planeHeightM={planeHeightM}
          />
        </section>

        {resultsColumn}
      </div>
    </div>
    {workedSheet}
    </>
  )
}

export default App
