/** Keeping one continuous feed out of overlapping pages. */
import type { FeedEvent, FeedPage } from './backend.ts'

export interface FeedState {
  events: FeedEvent[]
  /** Byte to ask for next to go further back. null: this is the beginning. */
  older: number | null
}

export const EMPTY: FeedState = { events: [], older: null }
const MAX_KEPT = 1200

const key = (e: FeedEvent): string => e.ref ?? e.id

/** Add the newest page. If it no longer touches what is shown, start over instead of hiding a gap. */
export function addNewest(state: FeedState, page: FeedPage): FeedState {
  const known = new Set(state.events.map(key))
  const fresh = page.events.filter((e) => !known.has(key(e)))
  if (state.events.length && fresh.length === 0) return state
  if (!state.events.length || fresh.length === page.events.length) {
    return { events: page.events, older: page.older ?? null }
  }
  const events = [...state.events, ...fresh]
  if (events.length <= MAX_KEPT) return { events, older: state.older }
  const kept = events.slice(-MAX_KEPT)
  // Entries of one transcript line share its byte, and a page ends before that byte: keep lines whole.
  const start = Number(kept[0]?.ref?.split('.')[0])
  return Number.isFinite(start)
    ? { events: kept.filter((e) => !e.ref?.startsWith(`${start}.`)), older: nextStart(kept, start) }
    : { events: kept, older: null }
}

function nextStart(events: FeedEvent[], after: number): number | null {
  for (const e of events) {
    const start = Number(e.ref?.split('.')[0])
    if (start > after) return start
  }
  return null
}

export function addOlder(state: FeedState, page: FeedPage): FeedState {
  const known = new Set(state.events.map(key))
  return { events: [...page.events.filter((e) => !known.has(key(e))), ...state.events], older: page.older ?? null }
}

/** The tool of a feed row and what it works on. `text` has the two with two spaces in between. */
export function toolCall({ text, tool, summary }: FeedEvent): { name: string; summary: string } {
  if (tool) return { name: tool, summary: summary ?? '' }
  const [name = '', ...rest] = (text ?? '').split('  ')
  return { name, summary: rest.join('  ') }
}

export const FILTERS = ['all', 'text', 'tools', 'messages'] as const
export type Filter = (typeof FILTERS)[number]

export function matches(filter: Filter, { kind }: FeedEvent): boolean {
  if (filter === 'all') return true
  if (filter === 'text') return kind === 'text' || kind === 'error'
  if (filter === 'tools') return kind === 'tool'
  return kind === 'note' || kind === 'prompt'
}
