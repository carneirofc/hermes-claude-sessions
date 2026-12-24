/** Small pieces used in more than one place. */
import { Codicon, useValue } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'
import type { Session } from '../backend.ts'
import { Face } from '../faces/face.tsx'
import { age, quipFacts } from '../format.ts'
import { type Persona, quip } from '../persona/persona.ts'
import { STATE_LABELS, type State } from '../states.ts'
import { $settings } from '../store.ts'
import { useCharacter, useNow } from './hooks.ts'

const SHORT: Partial<Record<State, string>> = { queued: 'Queued', running: 'Running', waiting: 'Needs you' }

export function StateTag({ session, short }: { session: Session; short?: boolean }) {
  const now = useNow()
  const label = (short && SHORT[session.state]) || STATE_LABELS[session.state]
  const since = age(session.state === 'idle' || session.state === 'asleep' ? session.lastActivity : session.since, now)
  return (
    <span className={`cs-state cs-state-${session.state}`}>
      <span className="cs-state-label">{label}</span>
      {since && <span className="cs-age">{since}</span>}
    </span>
  )
}

/** A line in character. Marked as the plugin's own words, everywhere it appears. */
export function Quip({ session, persona }: { session: Session; persona: Persona }) {
  const now = useNow()
  const { quips } = useValue($settings)
  if (!quips) return null
  const line = quip(session.id, persona, session.state, quipFacts(session, now), now)
  if (!line) return null
  return (
    <span className="cs-quip" title="Flavour text from this plugin. The session did not say it, and it is never sent.">
      {line}
    </span>
  )
}

export function MiniFace({ session, size = 28 }: { session: Session; size?: number }) {
  const { persona } = useCharacter(session.id)
  return <Face seed={persona.faceSeed} look={persona.look} state={session.state} size={size} />
}

export function IconButton(props: {
  icon: string
  label: string
  onClick: () => void
  pressed?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      className="cs-icon"
      title={props.label}
      aria-label={props.label}
      aria-pressed={props.pressed}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      <Codicon name={props.icon} size={15} />
    </button>
  )
}

export function Chips<T extends string>(props: {
  label: string
  options: readonly { id: T; label: ReactNode; count?: number; alert?: boolean }[]
  value: T
  onChange: (id: T) => void
}) {
  return (
    <fieldset className="cs-chips" aria-label={props.label}>
      {props.options.map((o) => (
        <button
          key={o.id}
          type="button"
          className={`cs-chip${o.alert ? ' cs-chip-alert' : ''}`}
          aria-pressed={props.value === o.id}
          onClick={() => props.onChange(o.id)}
        >
          {o.label}
          {o.count !== undefined && <span className="cs-count">{o.count}</span>}
        </button>
      ))}
    </fieldset>
  )
}

/** Quick replies fill a composer. They never send. */
export function QuickReplies({ onPick, disabled }: { onPick: (text: string) => void; disabled?: boolean }) {
  const { quickReplies } = useValue($settings)
  if (!quickReplies.length) return null
  return (
    <div className="cs-quick">
      {quickReplies.map((text) => (
        <button
          key={text}
          type="button"
          className="cs-chip"
          disabled={disabled}
          title={`Put in the message box: ${text}`}
          onClick={() => onPick(text)}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

export const withReply = (draft: string, reply: string): string =>
  draft.trim() ? `${draft.trimEnd()}\n${reply}` : reply
