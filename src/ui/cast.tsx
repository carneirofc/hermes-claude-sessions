/** The cast: every session as a card or a row, with search, filters and multi-select. */
import { Codicon, EmptyState, useValue } from '@hermes/plugin-sdk'
import { useState } from 'react'
import type { Session } from '../backend.ts'
import { arrange, found, GROUP_LABELS, GROUPS, type Group, inGroup } from '../cast.ts'
import { Face } from '../faces/face.tsx'
import { activityText, finishedRange, folderName } from '../format.ts'
import { personaOf } from '../persona/persona.ts'
import { needsYou } from '../states.ts'
import { $custom, $names, $settings } from '../store.ts'
import { Chips, Quip, StateTag } from './bits.tsx'
import { useCharacter, useNow } from './hooks.ts'

export interface Selection {
  ids: ReadonlySet<string>
  toggle: (id: string) => void
}

/** Why a session can't take a message right now, or null when it can. */
export function unreachable(s: Session): string | null {
  if (s.state === 'finished') return 'It has finished'
  if (s.state === 'paused') return 'It is paused'
  return s.canMessage ? null : 'It has no inbox'
}

interface ItemProps {
  session: Session
  current: boolean
  selection: Selection | null
  onOpen: (id: string) => void
}

function useItem({ session, current, selection, onOpen }: ItemProps) {
  const { persona, custom } = useCharacter(session.id)
  const blocked = selection ? unreachable(session) : null
  const picked = selection?.ids.has(session.id) ?? false
  return {
    persona,
    pinned: custom.pinned,
    picked,
    button: {
      type: 'button' as const,
      'aria-pressed': selection ? picked : current,
      'aria-label': `${persona.name}, session ${session.name}`,
      title: blocked
        ? `${blocked}, so it can't receive a message`
        : [session.name, session.cwd].filter(Boolean).join('\n'),
      disabled: Boolean(blocked),
      onClick: () => (selection ? selection.toggle(session.id) : onOpen(session.id)),
    },
  }
}

const Tick = ({ on }: { on: boolean }) => (
  <span className={`cs-tick${on ? ' cs-tick-on' : ''}`}>{on && <Codicon name="check" size={11} />}</span>
)

function Card(props: ItemProps) {
  const { session } = props
  const now = useNow()
  const { persona, pinned, picked, button } = useItem(props)
  const folder = folderName(session)
  return (
    <button {...button} className={`cs-card cs-is-${session.state}`}>
      <span className="cs-card-top">
        <Face seed={persona.faceSeed} look={persona.look} state={session.state} size={62} />
        <span className="cs-names">
          <span className="cs-persona">
            <span className="cs-cut">{persona.name}</span>
            {pinned && <Codicon name="pinned" size={11} />}
          </span>
          <span className="cs-real">{session.name}</span>
          {(folder || !session.cwd) && <span className="cs-folder">{folder ?? 'Unknown folder'}</span>}
        </span>
        {props.selection && <Tick on={picked} />}
      </span>
      <StateTag session={session} short />
      <span className="cs-activity">{activityText(session, now)}</span>
      <Quip session={session} persona={persona} />
    </button>
  )
}

function Row(props: ItemProps) {
  const { session } = props
  const now = useNow()
  const { persona, pinned, picked, button } = useItem(props)
  const folder = folderName(session)
  return (
    <button {...button} className={`cs-row cs-is-${session.state}`}>
      {props.selection && <Tick on={picked} />}
      <Face seed={persona.faceSeed} look={persona.look} state={session.state} size={28} />
      <span className="cs-row-text">
        <span className="cs-row-names">
          <span className="cs-persona-inline">{persona.name}</span>
          {pinned && <Codicon name="pinned" size={11} />}
          <span className="cs-real-inline">{session.name}</span>
        </span>
        <span className="cs-row-activity">
          {folder ? `${folder} · ` : ''}
          {activityText(session, now)}
        </span>
      </span>
      {session.state !== 'finished' && <StateTag session={session} short />}
    </button>
  )
}

export function Cast(props: {
  sessions: Session[]
  finished: Session[]
  hours: number
  cut: boolean | undefined
  current: string | null
  selection: Selection | null
  onOpen: (id: string) => void
}) {
  const [chosen, setGroup] = useState<Group>('all')
  const [search, setSearch] = useState('')
  const custom = useValue($custom)
  const names = useValue($names)
  const settings = useValue($settings)

  // A finished session can't get a message, so it is no choice while picking who should.
  const withFinished = settings.finished && !props.selection
  const finished = withFinished ? props.finished : []
  const group = chosen === 'finished' && !withFinished ? 'all' : chosen
  const everyone = [...props.sessions, ...finished]
  const count = (g: Group) => everyone.filter((s) => inGroup(g, s)).length
  const waiting = props.sessions.filter((s) => needsYou(s.state)).length
  const options = GROUPS.filter((g) => g !== 'finished' || withFinished).map((g) => ({
    id: g,
    label: GROUP_LABELS[g],
    count: count(g),
    alert: g === 'needs' && waiting > 0,
  }))
  const query = search.trim()
  const show = (s: Session) =>
    inGroup(group, s) && (!query || found(query, s, personaOf(s.id, custom[s.id], names[s.id])))
  const live = arrange(props.sessions.filter(show), custom)
  const done = finished.filter(show)
  const Item = settings.layout === 'grid' ? Card : Row
  const item = (s: Session) => ({
    session: s,
    current: s.id === props.current,
    selection: props.selection,
    onOpen: props.onOpen,
  })

  return (
    <div className="cs-cast">
      <div className="cs-filters">
        <label className="cs-search">
          <Codicon name="search" size={13} />
          <input
            type="text"
            value={search}
            placeholder="Name, folder, branch or state"
            aria-label="Search sessions"
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setSearch('')}
          />
        </label>
        <Chips label="Filter by state" options={options} value={group} onChange={setGroup} />
      </div>
      <div className="cs-scroll">
        {live.length > 0 && (
          <div className={settings.layout === 'grid' ? 'cs-grid' : 'cs-list'}>
            {live.map((s) => (
              <Item key={s.id} {...item(s)} />
            ))}
          </div>
        )}
        {!live.length && !done.length && (
          <EmptyState
            title={everyone.length ? 'Nobody matches' : 'No Claude Code sessions running'}
            description={everyone.length ? 'Try another word or filter.' : 'They appear here as soon as one starts.'}
          />
        )}
        {done.length > 0 && (
          <section className="cs-finished">
            <h3>
              Recently finished <span>{finishedRange(finished.length, props.hours, props.cut)}, read-only</span>
            </h3>
            <div className="cs-list">
              {done.map((s) => (
                <Row key={s.id} {...item(s)} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
