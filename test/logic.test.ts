import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { type FeedEvent, normalise } from '../src/backend.ts'
import { arrange, found, inGroup } from '../src/cast.ts'
import { addNewest, addOlder, EMPTY, matches, toolCall } from '../src/feed.ts'
import {
  activityText,
  ago,
  branchName,
  dayLabel,
  duration,
  finishedRange,
  folderName,
  modelName,
  quipFacts,
  tokens,
  toolName,
  toolServer,
} from '../src/format.ts'
import { personaOf } from '../src/persona/persona.ts'
import { $custom, $settings, DEFAULTS, loadStore, setCustom } from '../src/store.ts'
import { NOW, SESSIONS } from './fixtures.ts'

const events = (from: number, to: number): FeedEvent[] =>
  Array.from({ length: to - from }, (_, i) => ({
    id: `e${from + i}`,
    at: null,
    kind: 'text',
    text: String(from + i),
    ref: `${(from + i) * 10}.0`,
  }))
const texts = (list: FeedEvent[]) => list.map((e) => Number(e.text))

test('formatting', () => {
  assert.equal(duration(59_000), 'under a minute')
  assert.equal(duration(95 * 60_000), '1 h 35 min')
  assert.equal(duration(26 * 3_600_000), '1 day')
  assert.equal(ago(NOW - 5000, NOW), 'just now')
  assert.equal(tokens(84_200), '84k')
  assert.equal(tokens(1_240_000), '1.2M')
  assert.equal(modelName('claude-sonnet-4-5-20250929'), 'sonnet 4.5')
  assert.equal(modelName('claude-example-7'), 'example 7')
})

test('activity text says only what is known', () => {
  const s = (patch: object) => normalise({ id: 'x', ...patch })
  const activity = { tool: 'mcp__docs__query', what: '/a/b/c.md', startedAt: NOW, running: true, parallel: 1 }
  assert.equal(activityText(s({ state: 'reading', activity }), NOW), 'query: c.md')
  assert.equal(
    activityText(s({ state: 'reading', activity: { ...activity, running: false } }), NOW),
    'Just finished query: c.md',
  )
  assert.equal(activityText(s({ state: 'working' }), NOW), 'Between tools')
  assert.equal(activityText(s({ state: 'waiting' }), NOW), 'Needs your input')
  assert.equal(activityText(s({ state: 'idle', lastActivity: NOW - 120_000 }), NOW), 'Quiet for 2 min')
})

test('a waiting session says what it needs, as precisely as the data allows', () => {
  const text = (patch: object) => activityText(normalise({ id: 'x', state: 'waiting', ...patch }), NOW)
  const asked = (tool: string) => ({ tool, what: '', startedAt: NOW, running: true, parallel: 1 })
  const question = 'Tea or coffee?'
  assert.equal(text({ waitingFor: 'input needed', question }), question)
  assert.equal(text({ question }), question)
  assert.equal(text({ waitingFor: 'permission to run Bash', question }), 'Needs: permission to run Bash')
  assert.equal(text({ waitingFor: 'input needed' }), 'Needs your input')

  const prompt = 'permission prompt'
  const bash = { ...asked('Bash'), what: 'Create a file' }
  assert.equal(text({ waitingFor: prompt, activity: bash }), 'Needs permission: Bash: Create a file')
  assert.equal(text({ waitingFor: prompt, activity: asked('ExitPlanMode') }), 'Wants its plan approved')
  // With several calls open, or one that just ended, nobody can tell which it is about.
  assert.equal(text({ waitingFor: prompt, activity: { ...bash, parallel: 2 } }), 'Needs your permission')
  assert.equal(text({ waitingFor: prompt, activity: { ...bash, running: false } }), 'Needs your permission')
  assert.equal(text({ waitingFor: prompt }), 'Needs your permission')
  // A backend that doesn't send the question yet.
  assert.equal(text({ waitingFor: 'input needed', activity: asked('AskUserQuestion') }), 'Asked you a question')
  assert.equal(text({ waitingFor: 'Input needed', activity: asked('ExitPlanMode') }), 'Wants its plan approved')
})

test('quip facts leave out what is unknown, trivial or over', () => {
  const s = (patch: object) => normalise({ id: 'x', state: 'running', since: NOW - 300_000, ...patch })
  const activity = { tool: 'Bash', what: '', startedAt: NOW, running: true, parallel: 1 }
  assert.deepEqual(quipFacts(s({ activity, todos: { done: 1, total: 4 }, subagents: 2 }), NOW), {
    tool: 'Bash',
    for: '5 min',
    left: 3,
    agents: 2,
  })
  assert.deepEqual(
    quipFacts(s({ activity: { ...activity, running: false }, todos: { done: 3, total: 4 }, subagents: 1 }), NOW),
    {
      tool: null,
      for: null,
      left: null,
      agents: null,
    },
  )
})

test('a v1 backend still gives usable sessions', () => {
  assert.equal(normalise({ id: 'x', status: 'busy' }).state, 'working')
  assert.equal(normalise({ id: 'x', status: 'paused' }).state, 'paused')
  assert.equal(normalise({ id: 'x', status: 'busy', build: 'queued' }).state, 'queued')
  assert.equal(normalise({ id: 'x', status: 'odd', state: 'odd' as never }).state, 'idle')
  assert.equal(normalise({ id: 'x', status: 'constructor' }).state, 'idle')
  assert.equal(normalise({ id: 'x' }).canMessage, true)
})

test('search and groups', () => {
  const s = SESSIONS[0]
  assert.ok(s)
  const persona = personaOf(s.id)
  for (const q of ['tide', 'HARBOUR', 'editing', 'neap tide', persona.name]) assert.ok(found(q, s, persona), q)
  assert.ok(!found('tide greenhouse', s, persona))
  for (const each of SESSIONS) {
    const groups = (['needs', 'busy', 'quiet', 'finished'] as const).filter((g) => inGroup(g, each))
    assert.equal(groups.length, 1, `${each.state} is in ${groups}`)
  }
})

test('who needs you comes first, then pins, then the given order', () => {
  const pinned = SESSIONS[5]
  assert.ok(pinned)
  const order = arrange(SESSIONS, { [pinned.id]: { pinned: true } }).map((s) => s.name)
  assert.deepEqual(order.slice(0, 5), [
    'greenhouse-dashboard',
    'orchard-map',
    'chess-clock',
    'tide-table-parser',
    'fix flaky kettle tests',
  ])
})

test('a tool row knows its tool and summary, whichever way the backend sends them', () => {
  const row = (patch: object) => toolCall({ id: 'e', at: null, kind: 'tool', text: '', ...patch })
  const plan = { name: 'mcp__desk__update_plan', summary: 'Tidy up' }
  assert.deepEqual(row({ text: 'mcp__desk__update_plan  Tidy up' }), plan)
  assert.deepEqual(row({ text: undefined, tool: 'mcp__desk__update_plan', summary: 'Tidy up' }), plan)
  assert.deepEqual(row({ text: 'old  text', tool: 'mcp__desk__update_plan', summary: 'Tidy up' }), plan)
  assert.deepEqual(row({ text: 'Read  /a  b' }), { name: 'Read', summary: '/a  b' })
  assert.deepEqual(row({ text: 'Mystery' }), { name: 'Mystery', summary: '' })
})

test('tool names read well', () => {
  assert.deepEqual([toolName('mcp__desk__update_plan'), toolServer('mcp__desk__update_plan')], ['update_plan', 'desk'])
  assert.deepEqual([toolName('Bash'), toolServer('Bash')], ['Bash', null])
  assert.equal(toolServer('mcp__0a1b2c3d-1111-4222-8333-444455556666__search'), null, 'an ID says nothing')
})

test('the finished list says how much of the time it covers', () => {
  assert.equal(finishedRange(20, 48, true), 'latest 20 in the last 48 hours')
  assert.equal(finishedRange(7, 48, false), 'last 48 hours')
  assert.equal(finishedRange(7, 1, false), 'last hour')
  assert.equal(finishedRange(1, 1, true), 'latest 1 in the last hour')
  // An older backend doesn't say whether it stopped early, so neither does the pane.
  assert.equal(finishedRange(20, 48, undefined), 'from the last 48 hours')
})

test('a detached HEAD is not a branch called HEAD', () => {
  assert.equal(branchName('HEAD'), 'detached')
  assert.equal(branchName('feat/HEAD'), 'feat/HEAD')
  assert.equal(branchName(null), null)
  const s = normalise({ id: 'x', branch: 'HEAD' })
  assert.ok(found('detached', s, personaOf('x')))
})

test('a folder is left out when it only repeats the name', () => {
  assert.equal(folderName(normalise({ id: 'x', name: 'chess-clock', cwd: '/work/chess-clock/' })), null)
  assert.equal(folderName(normalise({ id: 'x', name: 'chess', cwd: '/work/chess-clock' })), 'chess-clock')
  assert.equal(folderName(normalise({ id: 'x', name: 'chess' })), null)
})

test('days are named the way people say them', () => {
  const now = new Date(2031, 4, 14, 0, 30).getTime()
  const at = (...date: [number, number, number, number]) => new Date(...date).toISOString()
  assert.equal(dayLabel(at(2031, 4, 14, 0), now), 'Today')
  assert.equal(dayLabel(at(2031, 4, 13, 23), now), 'Yesterday')
  assert.match(dayLabel(at(2031, 4, 12, 23), now), /12/)
  assert.doesNotMatch(dayLabel(at(2031, 4, 12, 23), now), /2031/)
  assert.match(dayLabel(at(2030, 4, 12, 23), now), /2030/)
  assert.equal(dayLabel(null, now), '')
  assert.equal(dayLabel('nonsense', now), '')
})

test('the feed joins overlapping pages', () => {
  let feed = addNewest(EMPTY, { events: events(100, 180), older: 1000 })
  feed = addNewest(feed, { events: events(105, 185), older: 1050 })
  assert.deepEqual([feed.events.length, feed.older], [85, 1000])
  assert.equal(addNewest(feed, { events: events(105, 185), older: 1050 }), feed, 'nothing new, nothing to render')
  feed = addOlder(feed, { events: events(20, 100), older: 200 })
  assert.deepEqual([texts(feed.events)[0], feed.events.length, feed.older], [20, 165, 200])
})

test('a gap restarts the feed instead of hiding it', () => {
  const feed = addNewest(EMPTY, { events: events(0, 80), older: null })
  assert.deepEqual(addNewest(feed, { events: events(200, 280), older: 2000 }), {
    events: events(200, 280),
    older: 2000,
  })
})

test('a very long feed drops its oldest part but can load it again', () => {
  let feed = addNewest(EMPTY, { events: events(0, 80), older: null })
  for (let n = 40; n <= 1400; n += 40) feed = addNewest(feed, { events: events(n, n + 80), older: n * 10 })
  assert.ok(feed.events.length <= 1200)
  const first = texts(feed.events)[0] as number
  assert.equal(feed.older, first * 10)
  assert.deepEqual(
    texts(feed.events),
    Array.from({ length: 1480 - first }, (_, i) => first + i),
  )
})

test('feed filters cover every kind', () => {
  const kinds = ['text', 'tool', 'note', 'prompt', 'error'] as const
  const only = (f: 'text' | 'tools' | 'messages') =>
    kinds.filter((kind) => matches(f, { id: '', at: null, text: '', kind }))
  assert.deepEqual([only('text'), only('tools'), only('messages')], [['text', 'error'], ['tool'], ['note', 'prompt']])
})

test('storage survives junk and stays bounded', () => {
  const saved = new Map<string, unknown>([
    ['settings', { quips: false, quickReplies: 'nope' }],
    ['characters', ['nope']],
  ])
  const storage = {
    get: <T>(key: string, fallback: T) => (saved.has(key) ? (saved.get(key) as T) : fallback),
    set: (key: string, value: unknown) => void saved.set(key, value),
    remove: (key: string) => void saved.delete(key),
  }
  loadStore({ storage })
  assert.deepEqual($settings.get(), { ...DEFAULTS, quips: false })
  assert.deepEqual($custom.get(), {})
  setCustom('keep', { pinned: true })
  for (let i = 0; i < 400; i++) setCustom(`s${i}`, { name: `N${i}` })
  const kept = $custom.get()
  assert.equal(Object.keys(kept).length, 300)
  assert.ok(kept.keep?.pinned && kept.s399 && !kept.s0)
  setCustom('s399', { pinned: true })
  setCustom('s399', null)
  assert.deepEqual($custom.get().s399, { pinned: true })
  setCustom('s399', { pinned: false })
  assert.equal($custom.get().s399, undefined)
  assert.equal(saved.get('characters'), $custom.get())
})

test('the bundle imports only what the desktop loader provides', () => {
  const bundle = readFileSync('plugin/desktop/plugin.js', 'utf8')
  const imports = [...bundle.matchAll(/^import .*? from "([^"]+)";?$/gm)].map((m) => m[1])
  assert.deepEqual([...new Set(imports)].sort(), ['@hermes/plugin-sdk', 'react', 'react/jsx-runtime'])
  assert.ok(!/\bimport\(|\brequire\(/.test(bundle))
})
