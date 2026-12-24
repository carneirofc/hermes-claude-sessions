/** An invented machine. No real session, project, person or path appears here. */
import type { Asking, Detail, FeedEvent, Session, Subagent } from '../src/backend.ts'

export const NOW = Date.UTC(2031, 4, 14, 10, 30)
const MIN = 60_000
const id = (n: number): string => `${String(n).padStart(8, '0')}-5a5a-4b4b-8c8c-${String(n * 7919).padStart(12, '0')}`

function session(n: number, name: string, folder: string, patch: Partial<Session>): Session {
  return {
    id: id(n),
    name,
    cwd: `/work/${folder}`,
    status: 'busy',
    state: 'working',
    since: NOW - 3 * MIN,
    startedAt: NOW - 95 * MIN,
    lastActivity: NOW - 5000,
    canPause: true,
    canMessage: true,
    build: null,
    activity: null,
    waitingFor: null,
    question: null,
    error: null,
    model: 'claude-sonnet-4-5-20250929',
    branch: 'main',
    contextTokens: 84_200,
    todos: null,
    subagents: 0,
    ...patch,
  }
}

const doing = (tool: string, what: string, minutes = 0, parallel = 1) => ({
  tool,
  what,
  startedAt: NOW - minutes * MIN,
  running: true,
  parallel,
})

export const SESSIONS: Session[] = [
  session(11, 'tide-table-parser', 'harbour-tools', {
    state: 'editing',
    since: NOW - 1 * MIN,
    activity: doing('Edit', '/work/harbour-tools/src/parse_tides.py', 1),
    branch: 'feat/neap-tides',
    todos: { done: 3, total: 7 },
    subagents: 2,
  }),
  session(24, 'greenhouse-dashboard', 'greenhouse', {
    state: 'waiting',
    status: 'waiting',
    since: NOW - 12 * MIN,
    waitingFor: 'input needed',
    question: 'Which readings should the overview page show first?',
    activity: doing('AskUserQuestion', 'Which readings should the overview page show first?', 12),
    lastActivity: NOW - 12 * MIN,
  }),
  session(33, 'fix flaky kettle tests', 'kettle-firmware', {
    state: 'building',
    since: NOW - 6 * MIN,
    activity: doing('Bash', 'Build the firmware image', 6),
    build: 'building',
  }),
  session(42, 'recipe-import', 'cookbook', {
    state: 'reading',
    since: NOW,
    activity: doing('Grep', 'unit_price', 0, 3),
  }),
  session(57, 'postcard-renderer', 'postcards', {
    state: 'queued',
    since: null,
    build: 'queued',
    activity: doing('Bash', 'Build the release bundle', 4),
  }),
  session(63, 'chess-clock', 'chess-clock', {
    state: 'idle',
    status: 'idle',
    since: NOW - 9 * MIN,
    lastActivity: NOW - 9 * MIN,
  }),
  session(78, 'orchard-map', 'orchard', {
    state: 'error',
    status: 'idle',
    since: NOW - 4 * MIN,
    lastActivity: NOW - 4 * MIN,
    error: 'API Error: 529 overloaded. The service is busy, try again shortly.',
  }),
  session(81, 'radio-schedule', 'radio', {
    state: 'running',
    since: NOW - 2 * MIN,
    activity: doing('Bash', 'Run the integration tests', 2),
  }),
  session(96, 'moth-field-guide', 'moths', { state: 'paused', status: 'paused', since: null }),
  session(105, 'old-letters-archive', 'letters', {
    state: 'asleep',
    status: 'idle',
    since: NOW - 200 * MIN,
    lastActivity: NOW - 200 * MIN,
    canPause: false,
  }),
  session(119, 'bicycle-routes', 'routes', { state: 'working', since: NOW - 3 * MIN, branch: 'HEAD' }),
]

const ended = (n: number, name: string, folder: string, minutes: number, patch: Partial<Session> = {}) =>
  session(n, name, folder, {
    state: 'finished',
    status: 'finished',
    canPause: false,
    canMessage: false,
    since: NOW - minutes * MIN,
    lastActivity: NOW - minutes * MIN,
    startedAt: NOW - (minutes + 48) * MIN,
    ...patch,
  })

export const FINISHED: Session[] = [
  ended(201, 'lighthouse-lamp', 'lighthouse-lamp', 38),
  ended(214, 'crossword-solver', 'crossword', 130),
  ended(226, 'seed-catalogue', 'seeds', 610, { error: 'API Error: connection closed' }),
  ended(233, 'tram-timetable', 'trams', 1500),
]

const helper = (name: string, type: string, description: string, patch: Partial<Subagent>): Subagent => ({
  id: `agent-${name}`,
  type,
  description,
  model: 'claude-haiku-4-5-20251001',
  running: false,
  lastActivity: NOW - 20 * MIN,
  state: 'finished',
  since: null,
  activity: null,
  ...patch,
})

export const ASKING: Asking = {
  kind: 'question',
  questions: [
    {
      question: 'Which readings should the overview page show first?',
      header: 'Overview',
      multiSelect: false,
      options: [
        { label: 'Humidity', description: 'What the vents react to, so it changes most often.' },
        { label: 'Soil temperature', description: 'Slow, but it decides when seedlings move out.' },
        { label: 'Both side by side', description: 'Needs a wider page. Phones get them one below the other.' },
      ],
    },
  ],
}

export const DETAIL: Detail = {
  running: true,
  version: '2.1.0',
  promptAt: NOW - 14 * MIN,
  todos: [
    { text: 'Read the current parser', active: null, status: 'completed' },
    { text: 'Collect sample tables with neap tides', active: null, status: 'completed' },
    { text: 'Write failing tests', active: null, status: 'completed' },
    { text: 'Handle missing low-water rows', active: 'Handling missing low-water rows', status: 'in_progress' },
    { text: 'Convert heights to metres', active: null, status: 'pending' },
    { text: 'Update the command-line help', active: null, status: 'pending' },
    { text: 'Run the full test suite', active: null, status: 'pending' },
  ],
  subagents: [
    helper('a41', 'Explore', 'Find every caller of parse_row', {
      running: true,
      state: 'reading',
      lastActivity: NOW,
      activity: doing('Grep', 'parse_row('),
    }),
    helper('b52', 'general-purpose', 'Check the tide formula against the almanac', {
      running: true,
      state: 'working',
      lastActivity: NOW,
    }),
    helper('c63', 'Explore', 'List the sample data files', {}),
  ],
}

const LONG = `## Why the rows shift

The parser assumes **every** day has two high and two low waters. Around neap tides that is not true, so \`parse_row\` shifts the remaining rows up by one.

I'll change it to read the time column first and match heights by position:

1. Split each row on the column rulers, not on whitespace.
2. Treat an empty cell as *missing* instead of skipping it:
   \`\`\`python
   height = float(cell) if cell.strip() else None
   \`\`\`
3. Raise an error naming the line when a height has no time.

| Table | Waters | Before | After |
|---|---|---|---|
| \`spring.txt\` | 4 | right | right |
| \`neap.txt\` | 3 | shifted | right |

- The existing tests cover the common case only.
- After that I'll run the whole suite and compare the output with [last year's table](https://example.test/tides).`

const event = (n: number, minutes: number, kind: FeedEvent['kind'], text: string, more = false): FeedEvent => ({
  id: `e${n}`,
  at: new Date(NOW - minutes * MIN).toISOString(),
  kind,
  text,
  more,
  ref: `${n * 100}.0`,
})

export const EVENTS: FeedEvent[] = [
  event(1, 14, 'prompt', 'The tide tables come out wrong on days with only three waters. Find out why and fix it.'),
  event(2, 13, 'text', "I'll start with the parser and the sample tables."),
  event(3, 13, 'tool', 'Read  /work/harbour-tools/src/parse_tides.py', true),
  event(4, 12, 'tool', 'Bash  Run the parser tests', true),
  event(5, 9, 'text', LONG),
  event(6, 6, 'note', 'Please keep the old column names in the output.'),
  event(7, 6, 'text', 'Understood: `time`, `height` and `kind` stay **as they are**.'),
  event(8, 3, 'tool', 'Write  /work/harbour-tools/tests/test_neap_tides.py', true),
  { ...event(9, 2, 'tool', '', true), tool: 'mcp__almanac__update_plan', summary: 'Check against the almanac' },
  event(10, 1, 'tool', 'Edit  /work/harbour-tools/src/parse_tides.py', true),
]

/**
 * Answers like the real backend. Returns the calls it got, so tests can check them.
 * `overrides`: a part of a path, and what to answer or throw there. The first match counts.
 */
export function fakeRest(overrides: [part: string, answer: unknown][] = []) {
  const calls: { path: string; method: string; body?: unknown }[] = []
  const rest = async (path: string, opts?: { method?: string; body?: unknown }): Promise<unknown> => {
    calls.push({ path, method: opts?.method ?? 'GET', body: opts?.body })
    const hit = overrides.find(([part]) => path.includes(part))
    if (hit) {
      const value = typeof hit[1] === 'function' ? hit[1](path) : hit[1]
      if (value instanceof Error) throw value
      return value
    }
    if (path === '/sessions') return { api: 2, sessions: SESSIONS, warning: null }
    if (path === '/finished') return { sessions: FINISHED, hours: 48, cut: true }
    if (path.endsWith('/detail') && path.includes(id(24))) {
      return { ...DETAIL, todos: [], subagents: [], asking: ASKING }
    }
    if (path.endsWith('/detail')) return path.includes(id(11)) ? DETAIL : { ...DETAIL, todos: [], subagents: [] }
    if (path.includes('/events?before=')) {
      return { events: [event(0, 900, 'text', 'An older remark.')], older: null }
    }
    if (path.endsWith('/events')) return { events: EVENTS, older: 100 }
    if (path.includes('/entry')) {
      return { text: 'Read\n{\n  "file_path": "/work/harbour-tools/src/parse_tides.py"\n}', truncated: false }
    }
    return { ok: true }
  }
  return { rest, calls }
}
