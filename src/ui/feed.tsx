/** What a session said and did. Transcript text only ever becomes text, never HTML. */
import { Button, useQuery } from '@hermes/plugin-sdk'
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { backend, errorText, type FeedEvent, ID } from '../backend.ts'
import { addNewest, addOlder, EMPTY, FILTERS, type Filter, matches, toolCall } from '../feed.ts'
import { clock, dayLabel, toolName, toolServer } from '../format.ts'
import { Chips } from './bits.tsx'
import { useNow } from './hooks.ts'
import { Markdown } from './markdown.tsx'

const KIND_LABELS = {
  text: 'Claude',
  tool: 'Tool',
  note: 'Message received',
  prompt: 'Prompt',
  error: 'Error',
} as const

function ToolLine({ event }: { event: FeedEvent }) {
  const { name, summary } = toolCall(event)
  const server = toolServer(name)
  return (
    <>
      <span className="cs-tool" title={name}>
        {toolName(name)}
      </span>
      {server && <span className="cs-server"> {server}</span>}
      {summary && ` ${summary}`}
    </>
  )
}

/** The full entry of a tool call starts with the name, which its row already shows. */
const toolInput = (event: FeedEvent, full: string): string => {
  const { name } = toolCall(event)
  return full.startsWith(`${name}\n`) ? full.slice(name.length + 1) : full
}

const isLong = (text: string): boolean => text.length > 420 || text.split('\n').length > 8

function Entry({ sessionId, event }: { sessionId: string; event: FeedEvent }) {
  const [open, setOpen] = useState(false)
  const [full, setFull] = useState<{ text: string; truncated: boolean } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const { kind, ref } = event
  const fetchable = Boolean(event.more && ref)
  const expandable = fetchable || isLong(event.text ?? '')

  const toggle = async () => {
    setOpen(!open)
    if (open || !fetchable || full || !ref) return
    try {
      setFull(await backend.entry(sessionId, ref))
      setProblem(null)
    } catch (error) {
      setProblem(errorText(error))
    }
  }

  return (
    <div className={`cs-entry cs-entry-${kind}`}>
      <span className="cs-time">{clock(event.at)}</span>
      <div className="cs-entry-body">
        {kind !== 'text' && kind !== 'tool' && <span className="cs-kind">{KIND_LABELS[kind]}</span>}
        {kind === 'tool' ? (
          <>
            <div className={`cs-text${open ? '' : ' cs-clamp'}`}>
              <ToolLine event={event} />
            </div>
            {open && full && <div className="cs-text cs-input">{toolInput(event, full.text)}</div>}
          </>
        ) : kind === 'text' ? (
          <Markdown
            className={`cs-text${expandable && !open ? ' cs-clamp' : ''}`}
            text={open && full ? full.text : event.text}
          />
        ) : (
          <div className={`cs-text${open ? '' : ' cs-clamp'}`}>{open && full ? full.text : event.text}</div>
        )}
        {open && full?.truncated && (
          <span className="cs-kind">Cut here: the entry is longer than this view allows.</span>
        )}
        {open && problem && <span className="cs-problem">{problem}</span>}
        {expandable && (
          <button type="button" className="cs-more" aria-expanded={open} onClick={() => void toggle()}>
            {open ? 'Show less' : kind === 'tool' ? 'Input' : 'Show all'}
          </button>
        )}
      </div>
    </div>
  )
}

export function Feed({ sessionId, live }: { sessionId: string; live: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const heightBefore = useRef<number | null>(null)
  const [feed, setFeed] = useState(EMPTY)
  const [filter, setFilter] = useState<Filter>('all')
  const [loading, setLoading] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const { data, error, isLoading } = useQuery({
    queryKey: [ID, 'events', sessionId],
    queryFn: () => backend.events(sessionId),
    refetchInterval: live ? 3000 : false,
    retry: false,
    staleTime: 0,
  })

  useEffect(() => {
    if (data) setFeed((old) => addNewest(old, data))
  }, [data])

  const now = useNow()
  const shown = feed.events.filter((e) => matches(filter, e))
  const first = shown[0]?.id
  const last = shown.at(-1)?.id

  // Older entries push the page down: keep what was being read in place. Otherwise stay at the
  // newest entry, unless the user has scrolled up to read.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the ends of the list change
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    if (heightBefore.current !== null) {
      el.scrollTop += el.scrollHeight - heightBefore.current
      heightBefore.current = null
    } else if (follow.current) el.scrollTop = el.scrollHeight
  }, [first, last])

  let day = 'Today'

  const loadOlder = async () => {
    if (feed.older === null) return
    setLoading(true)
    try {
      const page = await backend.events(sessionId, feed.older)
      heightBefore.current = box.current?.scrollHeight ?? null
      follow.current = false
      setFeed((old) => addOlder(old, page))
      setProblem(null)
    } catch (e) {
      setProblem(errorText(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <div className="cs-feed-bar">
        <Chips
          label="Filter the feed"
          options={FILTERS.map((id) => ({ id, label: id[0]?.toUpperCase() + id.slice(1) }))}
          value={filter}
          onChange={setFilter}
        />
      </div>
      <div
        ref={box}
        className="cs-feed"
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
        }}
      >
        {feed.older !== null && (
          <Button variant="ghost" size="xs" loading={loading} onClick={() => void loadOlder()}>
            Load older
          </Button>
        )}
        {problem && <p className="cs-problem">{problem}</p>}
        {Boolean(error) && <p className="cs-problem">{errorText(error)}</p>}
        {!error && !shown.length && (
          <p className="cs-hint">
            {isLoading ? 'Loading…' : feed.events.length ? 'Nothing of this kind in what is loaded.' : 'Nothing yet.'}
          </p>
        )}
        {shown.map((event) => {
          // Times alone say nothing about the day. A feed that starts today needs no heading.
          const label = dayLabel(event.at, now)
          const changed = label && label !== day
          if (changed) day = label
          return (
            <Fragment key={event.ref ?? event.id}>
              {changed && <p className="cs-day">{label}</p>}
              <Entry sessionId={sessionId} event={event} />
            </Fragment>
          )
        })}
      </div>
    </>
  )
}
