/** One message to several sessions, always confirmed by name, with a result for each. */
import { Button, Codicon, ConfirmDialog, Textarea, useValue } from '@hermes/plugin-sdk'
import { useState } from 'react'
import { backend, errorText, type Session } from '../backend.ts'
import { personaOf } from '../persona/persona.ts'
import { $custom, $names } from '../store.ts'
import { MiniFace, QuickReplies, withReply } from './bits.tsx'
import { onSubmitEnter } from './detail.tsx'

interface Outcome {
  session: Session
  problem: string | null
}

export function Broadcast(props: { chosen: Session[]; onSent: (delivered: string[]) => void; onClose: () => void }) {
  const [text, setText] = useState('')
  /** Who was named in the dialog. Fixed when it opens, so a poll can't change who gets the message. */
  const [asking, setAsking] = useState<Session[] | null>(null)
  const [outcomes, setOutcomes] = useState<Outcome[]>([])
  const custom = useValue($custom)
  const names = useValue($names)
  const name = (s: Session) => `${personaOf(s.id, custom[s.id], names[s.id]).name} (${s.name})`
  const count = (n: number) => `${n} session${n === 1 ? '' : 's'}`

  const ask = () => {
    if (text.trim() && props.chosen.length) setAsking(props.chosen)
  }

  const send = async () => {
    const recipients = asking ?? []
    const message = text.trim()
    const results = await Promise.all(
      recipients.map(async (session): Promise<Outcome> => {
        try {
          await backend.message(session.id, message)
          return { session, problem: null }
        } catch (error) {
          return { session, problem: errorText(error) }
        }
      }),
    )
    setOutcomes(results)
    const delivered = results.filter((r) => !r.problem).map((r) => r.session.id)
    if (delivered.length === results.length) setText('')
    // Whoever failed stays selected, so sending again reaches only them.
    props.onSent(delivered)
  }

  return (
    <div className="cs-composer cs-broadcast">
      {outcomes.length > 0 && (
        <ul className="cs-outcomes" aria-label="Delivery results">
          {outcomes.map(({ session, problem }) => (
            <li key={session.id} className={problem ? 'cs-failed' : 'cs-ok'}>
              <Codicon name={problem ? 'error' : 'pass'} size={13} />
              <span>
                {name(session)}: {problem ?? 'sent'}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="cs-broadcast-head">
        <span>{props.chosen.length ? `Message ${count(props.chosen.length)}` : 'Pick who should get the message'}</span>
        <Button size="xs" variant="ghost" onClick={props.onClose}>
          Done
        </Button>
      </div>
      <QuickReplies onPick={(reply) => setText(withReply(text, reply))} />
      <div className="cs-composer-row">
        <Textarea
          className="cs-textarea"
          aria-label="Message to the selected sessions"
          maxLength={8000}
          rows={2}
          value={text}
          placeholder="One message, sent to each of them"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => onSubmitEnter(e, ask)}
        />
        <Button size="sm" disabled={!text.trim() || !props.chosen.length} onClick={ask}>
          Review
        </Button>
      </div>
      <ConfirmDialog
        open={asking !== null}
        onClose={() => setAsking(null)}
        onConfirm={send}
        dismissOnConfirm
        title={`Send to ${count(asking?.length ?? 0)}?`}
        description="Each one reads it after its current step."
        confirmLabel={`Send to ${asking?.length ?? 0}`}
      >
        <div className="cs-review">
          <ul>
            {asking?.map((s) => (
              <li key={s.id}>
                <MiniFace session={s} />
                <span>{name(s)}</span>
              </li>
            ))}
          </ul>
          <blockquote>{text.trim()}</blockquote>
        </div>
      </ConfirmDialog>
    </div>
  )
}
