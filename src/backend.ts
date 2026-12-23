/** The plugin's own REST backend: shapes and calls. */
import type { PluginContext } from '@hermes/plugin-sdk'
import { isState, type State } from './states.ts'

export const ID = 'claude-sessions'
export const PANE = `${ID}:pane`
export const SESSIONS_KEY = [ID, 'sessions'] as const

export interface Activity {
  tool: string
  what: string
  startedAt: number | null
  /** False when the tool has just ended and nothing newer started. */
  running: boolean
  parallel: number
}

export interface Session {
  id: string
  name: string
  cwd: string | null
  status: string
  state: State
  since: number | null
  startedAt: number | null
  lastActivity: number | null
  canPause: boolean
  canMessage: boolean
  build: 'building' | 'queued' | null
  activity: Activity | null
  waitingFor: string | null
  /** The question it waits on, in one line. Its options are in the detail. */
  question: string | null
  error: string | null
  model: string | null
  branch: string | null
  contextTokens: number | null
  todos: { done: number; total: number } | null
  subagents: number
}

export interface Todo {
  text: string
  active: string | null
  status: 'pending' | 'in_progress' | 'completed'
}

export interface Subagent {
  id: string
  type: string
  description: string
  model: string | null
  running: boolean
  lastActivity: number
  state: State
  since: number | null
  activity: Activity | null
}

export interface Question {
  question: string
  header: string
  multiSelect: boolean
  options: { label: string; description: string }[]
}

/** What a waiting session asked its user. */
export type Asking = { kind: 'question'; questions: Question[] } | { kind: 'plan'; plan: string }

export interface Detail {
  running: boolean
  version: string | null
  promptAt: number | null
  todos: Todo[]
  subagents: Subagent[]
  /** Absent from older backends. */
  asking?: Asking | null
}

export interface FeedEvent {
  id: string
  at: string | null
  kind: 'text' | 'tool' | 'note' | 'prompt' | 'error'
  text: string
  /** Tool calls only. Absent from older backends, which put both into `text`. */
  tool?: string
  summary?: string
  /** There is more than `text` shows; `ref` fetches it. */
  more?: boolean
  ref?: string
}

export interface FeedPage {
  events: FeedEvent[]
  older?: number | null
}

let rest: PluginContext['rest'] | null = null

export function connect(ctx: Pick<PluginContext, 'rest'>): void {
  rest = ctx.rest
}

function call<T>(path: string, opts?: { method: string; body?: unknown }): Promise<T> {
  if (!rest) return Promise.reject(new Error('The plugin is not connected yet'))
  return rest<T>(path, opts)
}

/** Names come from whoever started the session. A huge one would push the buttons out of a dialog. */
const MAX_NAME = 200

const V1_STATES = new Map<string | undefined, State>([
  ['busy', 'working'],
  ['paused', 'paused'],
  ['waiting', 'waiting'],
])

/** Fill in what an older backend leaves out, and never trust a state this pane can't draw. */
export function normalise(raw: Partial<Session> & { id: string }): Session {
  const fallback = raw.build === 'queued' ? 'queued' : raw.build === 'building' ? 'building' : V1_STATES.get(raw.status)
  return {
    cwd: null,
    status: 'unknown',
    since: null,
    startedAt: null,
    lastActivity: null,
    canPause: false,
    canMessage: true,
    build: null,
    activity: null,
    waitingFor: null,
    question: null,
    error: null,
    model: null,
    branch: null,
    contextTokens: null,
    todos: null,
    subagents: 0,
    ...raw,
    name: String(raw.name || 'Unnamed session').slice(0, MAX_NAME),
    state: isState(raw.state) ? raw.state : (fallback ?? 'idle'),
  }
}

export interface SessionList {
  /** Absent from the v1 backend. */
  api?: number
  warning?: string | null
  sessions: Session[]
}

export interface FinishedList {
  sessions: Session[]
  hours: number
  /** There are more within `hours` than were sent. Absent from older backends. */
  cut?: boolean
}

export const backend = {
  async sessions(): Promise<SessionList> {
    const list = await call<SessionList>('/sessions')
    return { ...list, sessions: list.sessions.map(normalise) }
  },
  async finished(): Promise<FinishedList> {
    const list = await call<FinishedList>('/finished')
    return { ...list, sessions: list.sessions.map(normalise) }
  },
  detail: (id: string) => call<Detail>(`/sessions/${id}/detail`),
  events: (id: string, before?: number) =>
    call<FeedPage>(`/sessions/${id}/events${before === undefined ? '' : `?before=${before}`}`),
  entry: (id: string, ref: string) =>
    call<{ text: string; truncated: boolean }>(`/sessions/${id}/entry?ref=${encodeURIComponent(ref)}`),
  message: (id: string, text: string) => call(`/sessions/${id}/message`, { method: 'POST', body: { text } }),
  pause: (id: string) => call(`/sessions/${id}/pause`, { method: 'POST' }),
  resume: (id: string) => call(`/sessions/${id}/resume`, { method: 'POST' }),
}

export const errorText = (error: unknown): string => String((error as Error)?.message ?? error ?? 'Unknown error')
