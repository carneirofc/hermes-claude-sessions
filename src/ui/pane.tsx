/** The pane: polling, layout and which view is open. */
import { EmptyState, useQuery, useValue } from '@hermes/plugin-sdk'
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { backend, errorText, ID, SESSIONS_KEY, type Session } from '../backend.ts'
import faces from '../faces/faces.css'
import { $custom, $settings, loadSelected, saveSelected, setSettings, settleNames } from '../store.ts'
import { IconButton } from './bits.tsx'
import { Broadcast } from './broadcast.tsx'
import { Cast, unreachable } from './cast.tsx'
import { Detail } from './detail.tsx'
import { Now, useClearance, useClock, useOnScreen, useWidth } from './hooks.ts'
import css from './pane.css'
import { Preferences } from './preferences.tsx'

/** From this width the cast stays beside the open session. */
const WIDE = 680

export function Pane({ copy }: { copy: (text: string) => Promise<boolean> }) {
  const root = useRef<HTMLDivElement>(null)
  const width = useWidth(root)
  const clear = useClearance(root)
  const onScreen = useOnScreen()
  const now = useClock(onScreen)
  const settings = useValue($settings)
  const [openId, setOpenId] = useState(loadSelected)
  const [preferences, setPreferences] = useState(false)
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null)

  // Nothing is polled while nobody can see it.
  const running = useQuery({
    queryKey: SESSIONS_KEY,
    queryFn: backend.sessions,
    refetchInterval: 4000,
    enabled: onScreen,
    retry: false,
    staleTime: 0,
  })
  const old = (running.data?.api ?? 1) < 2
  const past = useQuery({
    queryKey: [ID, 'finished'],
    queryFn: backend.finished,
    refetchInterval: 30_000,
    enabled: onScreen && settings.finished && Boolean(running.data) && !old,
    retry: false,
    staleTime: 0,
  })

  const sessions = running.data?.sessions ?? []
  const live = new Set(sessions.map((s) => s.id))
  const finished = settings.finished ? (past.data?.sessions ?? []).filter((s) => !live.has(s.id)) : []

  // Before anything is painted, so nobody is seen under a name that is taken.
  const custom = useValue($custom)
  const everyone = [...sessions, ...finished]
  const ids = everyone.map((s) => s.id).join()
  // biome-ignore lint/correctness/useExhaustiveDependencies: names depend on who is here and what was typed
  useLayoutEffect(() => settleNames(everyone), [ids, custom])

  // Whoever is open stays open when the session ends, before it shows up as finished.
  const lastSeen = useRef<Session | null>(null)
  const listed = everyone.find((s) => s.id === openId)
  if (listed) lastSeen.current = listed
  const ghost = !listed && running.data && lastSeen.current?.id === openId ? lastSeen.current : null
  const open: Session | null = listed ?? (ghost && { ...ghost, state: 'finished', activity: null, build: null }) ?? null

  const show = (id: string | null) => {
    setOpenId(id)
    saveSelected(id)
  }
  const toggle = (id: string) => {
    const next = new Set(chosen)
    if (!next.delete(id)) next.add(id)
    setChosen(next)
  }

  const wide = width >= WIDE
  const castVisible = !preferences && (wide || !open || chosen !== null)
  const problem = running.error ? errorText(running.error) : null

  let body: ReactNode = null
  if (!running.data) {
    body = problem ? (
      <EmptyState
        title="Can't reach the sessions backend"
        description={`${problem}. It has to be enabled in the profile you are using, so open a chat of the profile it was installed for.`}
      />
    ) : (
      <EmptyState title="Loading sessions…" />
    )
  } else if (preferences) {
    body = <Preferences onClose={() => setPreferences(false)} />
  } else {
    body = (
      <>
        {castVisible && (
          <div className="cs-side">
            <Cast
              sessions={sessions}
              finished={finished}
              hours={past.data?.hours ?? 0}
              cut={past.data?.cut}
              current={open?.id ?? null}
              selection={chosen && { ids: chosen, toggle }}
              onOpen={show}
            />
            {chosen && (
              <Broadcast
                chosen={sessions.filter((s) => chosen.has(s.id) && !unreachable(s))}
                onSent={(sent) => setChosen((now) => new Set([...(now ?? [])].filter((id) => !sent.includes(id))))}
                onClose={() => setChosen(null)}
              />
            )}
          </div>
        )}
        {open && (wide || !chosen) && (
          <Detail key={open.id} session={open} live={onScreen} copy={copy} onBack={() => show(null)} />
        )}
      </>
    )
  }

  return (
    <Now value={now}>
      <style>{faces + css}</style>
      <div
        ref={root}
        className={`cs-root${wide && open ? ' cs-split' : ''}${onScreen && settings.motion ? '' : ' cs-still'}${clear.className}`}
        style={clear.style}
      >
        {castVisible && running.data && (
          <div className="cs-bar">
            <strong>{sessions.length} running</strong>
            <span className="cs-gap" />
            <IconButton
              icon={settings.layout === 'grid' ? 'list-unordered' : 'layout'}
              label={settings.layout === 'grid' ? 'Show as a list' : 'Show as cards'}
              onClick={() => setSettings({ layout: settings.layout === 'grid' ? 'list' : 'grid' })}
            />
            <IconButton
              icon="megaphone"
              label="Message several sessions"
              pressed={chosen !== null}
              onClick={() => setChosen(chosen ? null : new Set())}
            />
            <IconButton icon="settings-gear" label="Settings" onClick={() => setPreferences(true)} />
          </div>
        )}
        {running.data && problem && <p className="cs-notice">Not updating: {problem}</p>}
        {running.data?.warning && <p className="cs-notice">{running.data.warning}</p>}
        {running.data && old && (
          <p className="cs-notice">The backend is older than this pane. Install both parts to see everything.</p>
        )}
        {Boolean(past.error) && <p className="cs-notice">Finished sessions are unavailable: {errorText(past.error)}</p>}
        <div className="cs-body">{body}</div>
      </div>
    </Now>
  )
}
