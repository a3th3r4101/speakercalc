import { Link2 } from 'lucide-react'
import { linkGroups, trimLimit } from '../state/report'
import { MAX_TRIM_DB, MIN_TRIM_DB, type RoomAction, type RoomState } from '../state/room'
import { displayName, formatTrim } from './format'
import { TrimButtons } from './TrimButtons'

interface Props {
  state: RoomState
  dispatch: (a: RoomAction) => void
}

/** Every link group in use, with buttons that move the whole group's trim together. */
export function LinkGroupsPanel({ state, dispatch }: Props) {
  const groups = linkGroups(state)
  return (
    <section className="panel" aria-label="Linked speakers">
      <h2>
        <Link2 size={18} aria-hidden="true" /> Linked speakers
      </h2>
      {groups.length === 0 ? (
        <p className="hint">
          Select a speaker and choose a link group to tie it to others, main or delay. Linked speakers move up
          and down in level together.
        </p>
      ) : (
        <ul className="delay-list">
          {groups.map(({ group, members }) => (
            <li key={group} className="delay-item">
              <div className="delay-head">
                <strong>Group {group}</strong>
                <span className="hint">
                  {members.length} speaker{members.length === 1 ? '' : 's'}
                </span>
              </div>
              <ul className="link-members">
                {members.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      className="link-member"
                      onClick={() => dispatch({ type: 'select', id: s.id })}
                    >
                      {displayName(s.name)} ({s.role})
                    </button>
                    <span className="num">{formatTrim(s.trimDb)}</span>
                  </li>
                ))}
              </ul>
              {trimLimit(members).atMax && (
                <p className="hint">
                  {displayName(trimLimit(members).atMax!.name)} is at +{MAX_TRIM_DB} dB: the group cannot go higher.
                </p>
              )}
              {trimLimit(members).atMin && (
                <p className="hint">
                  {displayName(trimLimit(members).atMin!.name)} is at {MIN_TRIM_DB} dB: the group cannot go lower.
                </p>
              )}
              <TrimButtons
                label={`group ${group}`}
                onAdjust={(deltaDb) => dispatch({ type: 'adjustGroupTrim', group, deltaDb })}
              />
            </li>
          ))}
        </ul>
      )}
      <p className="hint">Each speaker keeps its own trim; a group nudge moves them all by the same dB.</p>
    </section>
  )
}
