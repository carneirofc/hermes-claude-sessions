/** One session up close. */
import { Button, Codicon, ConfirmDialog, host, Input, queryClient, Textarea, useQuery } from '@hermes/plugin-sdk'
import { type ReactNode, useState } from 'react'
import {
  type Asking,
  backend,
  type Detail as DetailData,
  errorText,
  ID,
  SESSIONS_KEY,
  type Session,
  type Subagent,
} from '../backend.ts'
import { Face } from '../faces/face.tsx'
import { ROSTER } from '../faces/roster.tsx'
import { activityText, ago, branchName, duration, modelName, tokens, waitReason } from '../format.ts'
import { ARCHETYPES } from '../persona/archetypes.ts'
import type { Custom, Persona } from '../persona/persona.ts'
import { STATE_LABELS } from '../states.ts'
import { setCustom } from '../store.ts'
import { Chips, IconButton, QuickReplies, Quip, StateTag, withReply } from './bits.tsx'
import { Feed } from './feed.tsx'
import { useCharacter, useNow } from './hooks.ts'

const TABS = ['feed', 'tasks', 'crew'] as const
type Tab = (typeof TABS)[number]

export function onSubmitEnter(e: React.KeyboardEvent, submit: () => void): void {
  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
    e.preventDefault()
    submit()
  }
}

function PauseButton({ session }: { session: Session }) {
  const [asking, setAsking] = useState(false)
  const [working, setWorking] = useState(false)
  const paused = session.state === 'paused'

  if (!session.canPause) {
    return (
      <span
        className="cs-hint"
        title="It shares a process group with another app, so pausing it would freeze that app too."
      >
        Can't be paused
      </span>
    )
  }

  const run = async () => {
    setWorking(true)
    try {
      await (paused ? backend.resume(session.id) : backend.pause(session.id))
    } catch (error) {
      host.notifyError(error, paused ? 'Could not resume' : 'Could not pause')
    } finally {
      await queryClient.invalidateQueries({ queryKey: SESSIONS_KEY })
      setWorking(false)
    }
  }
  const holdsSlot = session.build === 'building'
  const building = holdsSlot || session.state === 'building'

  return (
    <>
      <Button
        size="xs"
        variant="secondary"
        loading={working}
        onClick={() => (building && !paused ? setAsking(true) : void run())}
      >
        <Codicon name={paused ? 'debug-continue' : 'debug-pause'} />
        {paused ? 'Resume' : 'Pause'}
      </Button>
      <ConfirmDialog
        open={asking}
        onClose={() => setAsking(false)}
        onConfirm={run}
        dismissOnConfirm
        title={`Pause ${session.name}?`}
        description={
          holdsSlot
            ? 'It is using the shared build slot. Every queued session will wait until you resume it.'
            : 'It is in the middle of a build. The build stops where it is until you resume it.'
        }
        confirmLabel="Pause"
      />
    </>
  )
}

/** Unsent text per session, so looking at someone else doesn't lose it. */
const drafts = new Map<string, string>()

function Composer({ session, name }: { session: Session; name: string }) {
  const [text, setText] = useState(() => drafts.get(session.id) ?? '')
  const [sending, setSending] = useState(false)
  const blocked =
    session.state === 'paused'
      ? 'Resume the session to send a message'
      : session.canMessage
        ? null
        : 'This session has no inbox'

  const change = (value: string) => {
    setText(value)
    if (value) drafts.set(session.id, value)
    else drafts.delete(session.id)
  }

  const send = async () => {
    const message = text.trim()
    if (!message || sending || blocked) return
    setSending(true)
    try {
      await backend.message(session.id, message)
      change('')
      host.notify({ kind: 'success', message: `Sent to ${session.name}. Claude reads it after its current step.` })
    } catch (error) {
      host.notifyError(error, 'Message not sent')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="cs-composer">
      <QuickReplies disabled={Boolean(blocked) || sending} onPick={(reply) => change(withReply(text, reply))} />
      <div className="cs-composer-row">
        <Textarea
          className="cs-textarea"
          aria-label={`Message ${session.name}`}
          disabled={Boolean(blocked)}
          readOnly={sending}
          maxLength={8000}
          rows={2}
          value={text}
          placeholder={blocked ?? `Message ${name} (${session.name})`}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => onSubmitEnter(e, () => void send())}
        />
        <Button size="sm" disabled={Boolean(blocked) || !text.trim()} loading={sending} onClick={() => void send()}>
          Send
        </Button>
      </div>
    </div>
  )
}

/** What the session waits for. Only to read: a message from this pane would not count as an answer. */
function AskingBlock({ asking }: { asking: Asking }) {
  const plan = asking.kind === 'plan'
  return (
    <section className="cs-asking" aria-label={plan ? 'Plan to approve' : 'Question for you'}>
      {plan ? (
        <p className="cs-plan">{asking.plan}</p>
      ) : (
        asking.questions.map((q, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: questions have no ID and never reorder
          <div key={i}>
            {q.header && <span className="cs-kind">{q.header}</span>}
            <p className="cs-question">{q.question}</p>
            <ul>
              {q.options.map((o, n) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: neither do their options
                <li key={n}>
                  {o.label}
                  {o.description && <span>{o.description}</span>}
                </li>
              ))}
            </ul>
            {q.multiSelect && <span className="cs-kind">More than one can be chosen.</span>}
          </div>
        ))
      )}
      <p className="cs-hint">{plan ? 'Approved' : 'Answered'} in the session itself, not from here.</p>
    </section>
  )
}

function CharacterEditor({
  id,
  persona,
  custom,
  onDone,
}: {
  id: string
  persona: Persona
  custom: Custom
  onDone: () => void
}) {
  const [name, setName] = useState(persona.name)
  const save = () => {
    const wanted = name.trim().slice(0, 40)
    if (wanted && wanted !== persona.name) setCustom(id, { name: wanted })
    onDone()
  }
  return (
    <div className="cs-editor">
      <label htmlFor="cs-name">
        <span>Name</span>
        <Input
          id="cs-name"
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => onSubmitEnter(e, save)}
        />
      </label>
      <label>
        <span>Look</span>
        <select
          id="cs-look"
          value={persona.look ?? ''}
          onChange={(e) => setCustom(id, { look: e.target.value || undefined })}
        >
          <option value="">Generated face</option>
          {ROSTER.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}, {c.role.toLowerCase()}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Temperament</span>
        <select value={persona.archetype.id} onChange={(e) => setCustom(id, { archetype: e.target.value })}>
          {ARCHETYPES.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      <div className="cs-actions">
        <Button
          size="xs"
          variant="secondary"
          onClick={() => setCustom(id, { face: (custom.face ?? 0) + 1, look: undefined })}
        >
          <Codicon name="refresh" /> New face
        </Button>
        <Button
          size="xs"
          variant="ghost"
          onClick={() => {
            setCustom(id, null)
            onDone()
          }}
        >
          Reset
        </Button>
        <Button size="xs" onClick={save}>
          Done
        </Button>
      </div>
      <p className="cs-hint">Only this pane knows about it. The real session keeps its own name.</p>
    </div>
  )
}

function Facts({ session, detail }: { session: Session; detail: DetailData | undefined }) {
  const now = useNow()
  const done = session.state === 'finished'
  const facts: [string, ReactNode, string?][] = [
    ['Model', session.model && modelName(session.model), session.model ?? undefined],
    [
      'Branch',
      branchName(session.branch),
      session.branch === 'HEAD'
        ? 'Detached HEAD: a commit is checked out directly, so the session is not on a branch.'
        : (session.branch ?? undefined),
    ],
    [
      done ? 'Ran for' : 'Running for',
      session.startedAt && duration((done && session.lastActivity ? session.lastActivity : now) - session.startedAt),
      session.startedAt ? `Since ${new Date(session.startedAt).toLocaleString()}` : undefined,
    ],
    [
      'Context',
      session.contextTokens && `${tokens(session.contextTokens)} tokens`,
      'Tokens sent with the latest request',
    ],
    ['Last prompt', !done && detail?.promptAt && ago(detail.promptAt, now)],
    ['Claude Code', detail?.version],
  ]
  return (
    <dl className="cs-facts">
      {facts.map(
        ([label, value, title]) =>
          value && (
            <div key={label} title={title}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ),
      )}
    </dl>
  )
}

const TODO_ICONS = { completed: 'pass-filled', in_progress: 'play-circle', pending: 'circle-large-outline' } as const

function Tasks({ detail }: { detail: DetailData | undefined }) {
  if (!detail?.todos.length) return <p className="cs-hint cs-pad">No to-do list for this session.</p>
  return (
    <ul className="cs-todos">
      {detail.todos.map((todo, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: to-dos have no ID and never reorder
        <li key={i} className={`cs-todo cs-todo-${todo.status}`}>
          <Codicon name={TODO_ICONS[todo.status]} size={13} />
          <span>{todo.status === 'in_progress' && todo.active ? todo.active : todo.text}</span>
        </li>
      ))}
    </ul>
  )
}

function CrewMember({ agent }: { agent: Subagent }) {
  const now = useNow()
  return (
    <li className={`cs-agent${agent.running ? '' : ' cs-agent-done'}`}>
      <span className="cs-agent-face">
        <Face seed={agent.id} state={agent.state} size={agent.running ? 40 : 28} />
      </span>
      <div className="cs-agent-text">
        <strong>{agent.description || agent.type}</strong>
        <span>
          {agent.type}
          {agent.model ? ` · ${modelName(agent.model)}` : ''} ·{' '}
          {agent.running ? STATE_LABELS[agent.state] : `ended ${ago(agent.lastActivity, now)}`}
        </span>
        {agent.running && <span>{activityText(agent, now)}</span>}
      </div>
    </li>
  )
}

function Crew({ detail }: { detail: DetailData | undefined }) {
  if (!detail?.subagents.length) return <p className="cs-hint cs-pad">No subagents in this session.</p>
  return (
    <ul className="cs-crew">
      {[...detail.subagents]
        .sort((a, b) => Number(b.running) - Number(a.running))
        .map((agent) => (
          <CrewMember key={agent.id} agent={agent} />
        ))}
    </ul>
  )
}

export function Detail(props: {
  session: Session
  live: boolean
  copy: (text: string) => Promise<boolean>
  onBack: () => void
}) {
  const { session, live } = props
  const now = useNow()
  const { persona, custom } = useCharacter(session.id)
  const [editing, setEditing] = useState(false)
  const [tab, setTab] = useState<Tab>('feed')
  const finished = session.state === 'finished'
  const { data: detail, error } = useQuery({
    queryKey: [ID, 'detail', session.id],
    queryFn: () => backend.detail(session.id),
    refetchInterval: live && !finished ? 5000 : false,
    retry: false,
    staleTime: 0,
  })

  const copy = async (text: string, what: string) => {
    const ok = await props.copy(text)
    host.notify(
      ok
        ? { kind: 'success', message: `Copied ${what}.` }
        : { kind: 'error', message: 'The clipboard is not available.' },
    )
  }

  const asking = (session.state === 'waiting' && detail?.asking) || null
  const todos = detail?.todos ?? []
  const working = detail?.subagents.filter((a) => a.running).length ?? 0
  const tabs = [
    { id: 'feed' as const, label: 'Feed' },
    {
      id: 'tasks' as const,
      label: todos.length ? `Tasks ${todos.filter((t) => t.status === 'completed').length}/${todos.length}` : 'Tasks',
    },
    {
      id: 'crew' as const,
      label: detail?.subagents.length
        ? `Subagents ${working ? `${working} busy` : detail.subagents.length}`
        : 'Subagents',
    },
  ]

  return (
    <div className={`cs-detail cs-is-${session.state}`}>
      <header className="cs-hero">
        <div className="cs-hero-bar">
          <IconButton icon="arrow-left" label="Back to everyone" onClick={props.onBack} />
          <StateTag session={session} />
          <span className="cs-gap" />
          <IconButton
            icon={custom.pinned ? 'pinned' : 'pin'}
            label={custom.pinned ? 'Unpin' : 'Pin to the top'}
            pressed={Boolean(custom.pinned)}
            onClick={() => setCustom(session.id, { pinned: !custom.pinned })}
          />
          <IconButton
            icon="edit"
            label="Change name, face or temperament"
            pressed={editing}
            onClick={() => setEditing(!editing)}
          />
        </div>
        <div className="cs-hero-body">
          <div className="cs-hero-main">
            <Face
              seed={persona.faceSeed}
              look={persona.look}
              state={session.state}
              size={104}
              label={`${persona.name}, ${STATE_LABELS[session.state].toLowerCase()}`}
            />
            <div className="cs-hero-text">
              <h2>{persona.name}</h2>
              <span className="cs-role" title={persona.archetype.temperament}>
                {persona.archetype.name}
              </span>
              <span className="cs-real">{session.name}</span>
              <span className="cs-path" title={session.cwd ?? undefined}>
                {session.cwd ?? 'Unknown folder'}
              </span>
            </div>
          </div>
          {asking && <AskingBlock asking={asking} />}
          <Quip session={session} persona={persona} />
          {(!asking || waitReason(session)) && <p className="cs-now">{activityText(session, now)}</p>}
          {finished && session.error && <p className="cs-problem">Its last request failed: {session.error}</p>}
          {editing && (
            <CharacterEditor id={session.id} persona={persona} custom={custom} onDone={() => setEditing(false)} />
          )}
          <Facts session={session} detail={detail} />
          {Boolean(error) && <p className="cs-problem">{errorText(error)}</p>}
          <div className="cs-actions">
            {!finished && <PauseButton session={session} />}
            <Button size="xs" variant="ghost" onClick={() => void copy(session.id, 'the session ID')}>
              <Codicon name="copy" /> Copy ID
            </Button>
            {finished && (
              <Button
                size="xs"
                variant="ghost"
                title={session.cwd ? `Run it in ${session.cwd}` : undefined}
                onClick={() => void copy(`claude --resume ${session.id}`, 'the resume command')}
              >
                <Codicon name="terminal" /> Copy resume command
              </Button>
            )}
          </div>
        </div>
      </header>
      <nav className="cs-tabs">
        <Chips label="Detail sections" options={tabs} value={tab} onChange={setTab} />
      </nav>
      <div className="cs-tab" hidden={tab !== 'feed'}>
        <Feed sessionId={session.id} live={live && !finished} />
      </div>
      {tab !== 'feed' && (
        <div className="cs-scroll">{tab === 'tasks' ? <Tasks detail={detail} /> : <Crew detail={detail} />}</div>
      )}
      {finished ? (
        <p className="cs-hint cs-readonly">Finished, so this is read-only.</p>
      ) : (
        <Composer session={session} name={persona.name} />
      )}
    </div>
  )
}
