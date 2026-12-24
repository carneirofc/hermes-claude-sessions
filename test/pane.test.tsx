import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, test } from 'node:test'
import type { PluginContext } from '@hermes/plugin-sdk'
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import plugin from '../src/index.tsx'
import { personaOf } from '../src/persona/persona.ts'
import { ASKING, DETAIL, FINISHED, fakeRest, SESSIONS } from './fixtures.ts'
import { notices, paneVisible } from './sdk.tsx'

let root: Root
let box: HTMLElement
let storage: Map<string, unknown>
let copied: string[]

beforeEach(() => {
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
  storage = new Map()
  copied = []
  notices.length = 0
  paneVisible.set(true)
})
afterEach(async () => {
  await act(async () => root.unmount())
  box.remove()
})

async function start(overrides: Record<string, unknown> = {}) {
  const { rest, calls } = fakeRest(Object.entries(overrides))
  let render: (() => ReactNode) | undefined
  plugin.register({
    rest: rest as PluginContext['rest'],
    storage: {
      get: (key, fallback) => (storage.has(key) ? storage.get(key) : fallback) as typeof fallback,
      set: (key, value) => void storage.set(key, value),
      remove: (key) => void storage.delete(key),
    },
    os: { writeClipboard: async (text) => Boolean(copied.push(text)) },
    register(c) {
      if (c.area === 'panes') render = c.render
      return () => {}
    },
  })
  await act(async () => root.render(render?.()))
  await act(async () => {})
  return { calls, posts: () => calls.filter((c) => c.method === 'POST') }
}

const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)]
function button(name: string | RegExp): HTMLButtonElement {
  const label = (b: HTMLElement) => b.getAttribute('aria-label') ?? b.textContent?.trim() ?? ''
  const hit = all('button').find((b) => (typeof name === 'string' ? label(b) === name : name.test(label(b))))
  assert.ok(hit, `no button ${name}`)
  return hit as HTMLButtonElement
}
const click = (name: string | RegExp) => act(async () => button(name).click())
const text = () => box.textContent ?? ''
async function type(label: string, value: string) {
  const field = document.querySelector<HTMLTextAreaElement>(`[aria-label="${label}"]`)
  assert.ok(field, `no field ${label}`)
  await act(async () => {
    const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  return field
}
const open = (name: string) => click(new RegExp(`session ${name}`))

test('the cast shows every session with its real name and folder', async () => {
  await start()
  assert.equal(all('.cs-card').length, SESSIONS.length)
  for (const s of SESSIONS) assert.ok(text().includes(s.name) && text().includes(s.cwd?.split('/').pop() as string))
  assert.match(all('.cs-card')[0]?.textContent ?? '', /greenhouse-dashboard/)
  assert.equal(all('.cs-finished .cs-row').length, 4)
})

test('search and filter narrow the cast', async () => {
  await start()
  await click(/^Needs you/)
  assert.deepEqual(
    all('.cs-card .cs-real').map((e) => e.textContent),
    ['greenhouse-dashboard', 'orchard-map'],
  )
  await type('Search sessions', 'orchard')
  assert.equal(all('.cs-card').length, 1)
  await type('Search sessions', 'nothing like this')
  assert.match(text(), /Nobody matches/)
})

test('a question is shown with its options, and can not be answered here', async () => {
  await start()
  const question = ASKING.kind === 'question' ? ASKING.questions[0] : undefined
  assert.ok(question)
  const card = all('.cs-card').find((c) => c.textContent?.includes('greenhouse-dashboard'))
  assert.ok(card?.textContent?.includes(question.question) && !card.textContent.includes('input needed'))
  await open('greenhouse-dashboard')
  const block = all('.cs-asking')[0]
  for (const part of [question.question, ...question.options.flatMap((o) => [o.label, o.description])])
    assert.ok(block?.textContent?.includes(part), part)
  assert.match(block?.textContent ?? '', /answered in the session itself/i)
  assert.equal(block?.querySelectorAll('button, input, a, [role], [tabindex]').length, 0)
  assert.equal(all('.cs-hero')[0]?.textContent?.split(question.question).length, 2, 'the question is there once')
})

test('a plan is shown as plain text', async () => {
  const plan = '## Plan\n1. <b>Dig</b> the pond'
  await start({ '/detail': { ...DETAIL, asking: { kind: 'plan', plan } } })
  await open('greenhouse-dashboard')
  assert.ok(all('.cs-asking')[0]?.textContent?.includes(plan))
})

test('a question from a moment ago is not shown once the session moves on', async () => {
  await start({ '/detail': { ...DETAIL, asking: ASKING } })
  await open('tide-table-parser')
  assert.equal(all('.cs-asking').length, 0)
})

const chips = () =>
  Object.fromEntries(
    all('.cs-filters .cs-chip').map((c) => {
      const count = c.querySelector('.cs-count')?.textContent ?? ''
      return [c.textContent?.slice(0, -count.length), Number(count)]
    }),
  )
const listed = () => all('.cs-card, .cs-row').length

test('every filter shows as many sessions as it says', async () => {
  await start()
  assert.equal(chips().All, SESSIONS.length + FINISHED.length)
  for (const [label, count] of Object.entries(chips())) {
    await click(new RegExp(`^${label}`))
    assert.equal(listed(), count, label)
  }
  // Finished sessions can't get a message, so they are neither shown nor counted while picking.
  await click('Message several sessions')
  assert.deepEqual([chips().All, chips().Finished, listed()], [SESSIONS.length, undefined, SESSIONS.length])
  assert.equal(all('.cs-filters .cs-chip[aria-pressed=true]')[0]?.textContent, `All${SESSIONS.length}`)
  assert.match(all('.cs-bar strong')[0]?.textContent ?? '', new RegExp(`^${SESSIONS.length} running$`))
})

test('the finished list admits that it was cut', async () => {
  await start({ '/finished': { sessions: FINISHED, hours: 48, cut: true } })
  assert.match(text(), /latest 4 in the last 48 hours, read-only/)
})

test('a name that is also the folder is there once', async () => {
  await start({ '/finished': { sessions: [{ ...FINISHED[0], name: 'lamp', cwd: '/work/lamp' }], hours: 48 } })
  assert.equal(all('.cs-row')[0]?.textContent?.split('lamp').length, 2)
  const card = all('.cs-card').find((c) => c.textContent?.includes('chess-clock'))
  assert.equal(card?.textContent?.split('chess-clock').length, 2)
})

test('a detached HEAD is explained', async () => {
  await start({
    '/detail': DETAIL,
    '/events': { events: [] },
    '/finished': { sessions: [], hours: 1 },
    '/sessions': { api: 2, sessions: [{ ...SESSIONS[0], branch: 'HEAD' }] },
  })
  await open('tide-table-parser')
  const fact = all('.cs-facts div').find((d) => d.textContent?.startsWith('Branch'))
  assert.equal(fact?.textContent, 'Branchdetached')
  assert.match(fact?.title ?? '', /not on a branch/)
})

test('the feed marks where the day changes', async () => {
  const day = (days: number, hour: number) => {
    const at = new Date()
    at.setDate(at.getDate() - days)
    at.setHours(hour, 0, 0, 0)
    return at.toISOString()
  }
  const at = [day(1, 14), day(1, 23), null, day(0, 0), day(0, 0)]
  await start({
    '/events': {
      events: at.map((at, i) => ({ id: `${i}`, at, kind: 'prompt', text: `entry ${i}`, ref: `${i}.0` })),
      older: null,
    },
  })
  await open('tide-table-parser')
  const rows = all('.cs-feed > .cs-day, .cs-feed > .cs-entry').map(
    (e) => /Today|Yesterday|entry \d/.exec(e.textContent ?? '')?.[0],
  )
  assert.deepEqual(rows, ['Yesterday', 'entry 0', 'entry 1', 'entry 2', 'Today', 'entry 3', 'entry 4'])
})

test('a feed of today alone needs no date', async () => {
  await start({
    '/events': {
      events: [{ id: 'a', at: new Date().toISOString(), kind: 'text', text: 'hi', ref: '1.0' }],
      older: null,
    },
  })
  await open('tide-table-parser')
  assert.equal(all('.cs-day').length, 0)
})

test('quips are marked as flavour and can be turned off', async () => {
  await start()
  assert.equal(all('.cs-quip').length, SESSIONS.length)
  assert.match(all('.cs-quip')[0]?.title ?? '', /The session did not say it/)
  await click('Settings')
  await click('Quips')
  await click('Back')
  assert.equal(all('.cs-quip').length, 0)
  assert.equal((storage.get('settings') as { quips: boolean }).quips, false)
})

test('a message goes out as typed, never with a quip', async () => {
  const { posts } = await start()
  await open('tide-table-parser')
  const field = await type('Message tide-table-parser', '  hello <b>you</b> ')
  await act(async () =>
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })),
  )
  assert.deepEqual(
    posts().map((c) => [c.path, c.body]),
    [[`/sessions/${SESSIONS[0]?.id}/message`, { text: 'hello <b>you</b>' }]],
  )
  assert.equal(field.value, '')
})

test('a failed message keeps the text', async () => {
  await start({ '/message': new Error('This session has no inbox.') })
  await open('tide-table-parser')
  const field = await type('Message tide-table-parser', 'hello')
  await click('Send')
  assert.equal(field.value, 'hello')
  assert.deepEqual(notices.at(-1), { kind: 'error', title: 'Message not sent', message: 'This session has no inbox.' })
})

test('quick replies fill the box and do not send', async () => {
  const { posts } = await start()
  await open('recipe-import')
  await click('Status?')
  await click('Wrap up and summarise.')
  const field = document.querySelector<HTMLTextAreaElement>('[aria-label="Message recipe-import"]')
  assert.equal(field?.value, 'Status?\nWrap up and summarise.')
  assert.deepEqual(posts(), [])
})

test('broadcast names the recipients, waits for a yes, and reports each result', async () => {
  const refused = SESSIONS.find((s) => s.name === 'chess-clock')?.id as string
  const { posts } = await start({ [`${refused}/message`]: new Error('This session is paused.') })
  await click('Message several sessions')
  assert.ok(button(/session moth-field-guide/).disabled, 'a paused session cannot be picked')
  for (const name of ['tide-table-parser', 'recipe-import', 'chess-clock']) await open(name)
  await type('Message to the selected sessions', 'Please stop.')
  await click('Review')
  assert.deepEqual(posts(), [], 'nothing is sent before the confirmation')
  const dialog = document.querySelector('[role=dialog]')?.textContent ?? ''
  for (const name of ['tide-table-parser', 'recipe-import', 'chess-clock', 'Please stop.'])
    assert.ok(dialog.includes(name))
  await click('Send to 3')
  assert.equal(posts().length, 3)
  assert.equal(all('.cs-ok').length, 2)
  assert.match(all('.cs-failed')[0]?.textContent ?? '', /chess-clock\): This session is paused/)
  assert.match(text(), /Message 1 session/, 'only the failed one stays selected')
})

test('cancelling a broadcast sends nothing', async () => {
  const { posts } = await start()
  await click('Message several sessions')
  await open('recipe-import')
  await type('Message to the selected sessions', 'x')
  await click('Review')
  await click('Cancel')
  assert.deepEqual(posts(), [])
})

test('pausing a builder asks first; others pause at once', async () => {
  const { posts } = await start()
  await open('fix flaky kettle tests')
  await click('Pause')
  assert.deepEqual(posts(), [])
  assert.match(document.querySelector('[role=dialog]')?.textContent ?? '', /shared build slot/)
  await act(async () => document.querySelector<HTMLButtonElement>('[role=dialog] footer button:last-child')?.click())
  assert.match(posts()[0]?.path ?? '', /\/pause$/)
  await click('Back to everyone')
  await open('recipe-import')
  await click('Pause')
  assert.equal(posts().length, 2)
  await click('Back to everyone')
  await open('moth-field-guide')
  await click('Resume')
  assert.match(posts()[2]?.path ?? '', /\/resume$/)
})

test('a session that shares a unit has no pause button', async () => {
  await start()
  await open('old-letters-archive')
  assert.match(text(), /Can't be paused/)
})

test('only finished sessions offer the resume command, and they are read-only', async () => {
  await start()
  await open('tide-table-parser')
  assert.ok(!text().includes('Copy resume command'))
  await click('Copy ID')
  await click('Back to everyone')
  await open('lighthouse-lamp')
  await click('Copy resume command')
  assert.equal(copied[0], SESSIONS[0]?.id)
  assert.match(copied[1] ?? '', /^claude --resume [0-9a-f-]{36}$/)
  assert.equal(all('textarea').length, 0)
  assert.ok(!all('button').some((b) => /^(Pause|Resume|Stop|Kill|Start)$/.test(b.textContent?.trim() ?? '')))
})

test('rename, reroll, pin and reset are kept in storage', async () => {
  await start()
  await open('tide-table-parser')
  const id = SESSIONS[0]?.id as string
  const saved = () => (storage.get('characters') as Record<string, object>)[id]
  const face = () => document.querySelector('.cs-hero-main svg')?.innerHTML
  await click('Pin to the top')
  await click(/^Change name/)
  const before = face()
  await click('New face')
  assert.notEqual(face(), before)
  const field = document.querySelector<HTMLInputElement>('#cs-name')
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, 'Captain Tide')
    field?.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await click('Done')
  assert.deepEqual(saved(), { pinned: true, face: 1, name: 'Captain Tide' })
  assert.ok(text().includes('Captain Tide') && text().includes('tide-table-parser'))
  await click(/^Change name/)
  await click('Reset')
  assert.deepEqual(saved(), { pinned: true })
})

test('a roster character can be picked, and a new face goes back to a generated one', async () => {
  await start()
  await open('tide-table-parser')
  const id = SESSIONS[0]?.id as string
  const saved = () => (storage.get('characters') as Record<string, object>)[id]
  const face = () => document.querySelector('.cs-hero-main svg')?.innerHTML
  await click(/^Change name/)
  const before = face()
  const picker = document.querySelector<HTMLSelectElement>('#cs-look')
  assert.equal(picker?.options.length, 13)
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(picker, 'marisol')
    picker?.dispatchEvent(new Event('change', { bubbles: true }))
  })
  assert.deepEqual(saved(), { look: 'marisol' })
  assert.notEqual(face(), before)
  await click('New face')
  assert.deepEqual(saved(), { face: 1 })
})

test('two sessions with one generated name are told apart everywhere', async () => {
  // Both of these IDs give the same name.
  const ids = ['00000007-2222-4333-8444-555566667777', '0000004c-2222-4333-8444-555566667777']
  assert.equal(personaOf(ids[0] as string).name, personaOf(ids[1] as string).name)
  const [first, second] = ids.map((id, i) => ({ ...SESSIONS[0], id, name: `twin-${i}`, startedAt: i }))
  await start({
    '/finished': { sessions: [{ ...second, state: 'finished' }], hours: 48 },
    '/sessions/': { events: [], older: null, todos: [], subagents: [] },
    '/sessions': { api: 2, sessions: [first] },
  })
  const names = all('.cs-persona .cs-cut, .cs-persona-inline').map((e) => e.textContent)
  assert.equal(names.length, 2)
  assert.notEqual(names[0], names[1])
  await type('Search sessions', names[1] as string)
  assert.deepEqual([all('.cs-card').length, all('.cs-row').length], [0, 1])
  await open('twin-1')
  assert.equal(document.querySelector('.cs-hero h2')?.textContent, names[1])
})

test('the feed filters, expands and loads older entries', async () => {
  const { calls } = await start()
  await open('tide-table-parser')
  await click('Tools')
  assert.equal(all('.cs-entry').length, 5)
  await click('Input')
  assert.match(text(), /"file_path"/)
  await click('Messages')
  assert.equal(all('.cs-entry').length, 2)
  await click('Feed')
  await act(async () => all('.cs-feed-bar button')[0]?.click())
  await click('Load older')
  assert.match(all('.cs-entry')[0]?.textContent ?? '', /An older remark/)
  assert.ok(calls.some((c) => c.path.endsWith('/events?before=100')))
  assert.ok(!all('button').some((b) => b.textContent === 'Load older'))
})

test('a tool row shows the short name, with the full one on hover', async () => {
  const tool = 'mcp__desk__update_plan'
  const input = `{\n  "title": "Tidy up"\n}`
  await start({
    '/entry': { text: `${tool}\n${input}`, truncated: false },
    '/events': {
      events: [
        { id: 'a', at: null, kind: 'tool', text: `${tool}  Tidy up`, more: true, ref: '1.0' },
        { id: 'b', at: null, kind: 'tool', tool, summary: 'Tidy up', more: true, ref: '2.0' },
      ],
      older: null,
    },
  })
  await open('tide-table-parser')
  assert.deepEqual(
    all('.cs-entry .cs-text').map((e) => e.textContent),
    ['update_plan desk Tidy up', 'update_plan desk Tidy up'],
  )
  assert.equal(all('.cs-tool')[0]?.title, tool)
  await click('Input')
  const row = all('.cs-entry')[0]
  assert.equal(row?.querySelector('.cs-tool')?.textContent, 'update_plan', 'the name stays when it is open')
  assert.equal(row?.querySelector('.cs-input')?.textContent, input)
})

test("Claude's text is drawn as Markdown; what others wrote stays as it is", async () => {
  const text = '**bold** and `code`'
  const long = `# Report\n\n${'- a point\n'.repeat(20)}`
  const kinds = ['text', 'prompt', 'note', 'error'] as const
  const events = kinds.map((kind, i) => ({ id: kind, at: null, kind, text, ref: `${i}.0` }))
  await start({
    '/entry': { text: `${long}**the end**`, truncated: false },
    '/events': {
      events: [...events, { id: 'l', at: null, kind: 'text', text: long, more: true, ref: '9.0' }],
      older: null,
    },
  })
  await open('tide-table-parser')
  const entries = all('.cs-entry')
  assert.equal(entries[0]?.querySelector('.cs-md')?.textContent, 'bold and code')
  assert.equal(entries[0]?.querySelectorAll('strong, code').length, 2)
  for (const entry of entries.slice(1, 4)) assert.equal(entry.querySelector('.cs-text')?.textContent, text)
  // Nothing is cut without a way to see the rest.
  assert.deepEqual(
    [entries[0], entries[4]].map((e) => [
      Boolean(e?.querySelector('.cs-clamp')),
      Boolean(e?.querySelector('.cs-more')),
    ]),
    [
      [false, false],
      [true, true],
    ],
  )
  await click('Show all')
  assert.equal(entries[4]?.querySelector('.cs-clamp'), null)
  assert.equal(entries[4]?.querySelector('strong')?.textContent, 'the end')
})

test('transcript text is never HTML', async () => {
  const evil = '<img src=x onerror=alert(1)><script>alert(2)</script>'
  await start({
    '/events': { events: [{ id: 'e', at: null, kind: 'text', text: evil, ref: '1.0' }], older: null },
    '/detail': { todos: [], subagents: [] },
    '/finished': { sessions: [], hours: 1 },
    '/sessions': { api: 2, sessions: [{ ...SESSIONS[0], name: evil, error: evil, branch: evil }] },
  })
  await act(async () => all('.cs-card')[0]?.click())
  assert.ok(document.querySelector('.cs-entry')?.textContent?.includes(evil))
  assert.equal(all('img, script').length, 0)
})

test('nothing is polled while the pane is hidden, and faces hold still', async () => {
  paneVisible.set(false)
  const { calls } = await start()
  assert.deepEqual(calls, [])
  assert.ok(all('.cs-root')[0]?.classList.contains('cs-still'))
  await act(async () => paneVisible.set(true))
  assert.ok(calls.length > 0)
  assert.ok(!all('.cs-root')[0]?.classList.contains('cs-still'))
})

test('reduced motion turns every animation off', () => {
  const css = readFileSync('src/faces/faces.css', 'utf8')
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.csf \* \{\s*animation: none/)
})

test('an open session stays readable when it ends', async () => {
  let sessions = SESSIONS
  await start({
    '/finished': { sessions: [], hours: 48 },
    '/sessions/': { events: [], older: null, todos: [], subagents: [] },
    '/sessions': () => ({ api: 2, sessions }),
  })
  await open('recipe-import')
  sessions = SESSIONS.filter((s) => s.name !== 'recipe-import')
  await click('Back to everyone')
  await open('recipe-import')
  await act(async () =>
    (await import('./sdk.tsx')).queryClient.invalidateQueries({ queryKey: ['claude-sessions', 'sessions'] }),
  )
  assert.match(text(), /recipe-import/)
  assert.match(text(), /read-only/)
})

test('backend trouble is said out loud', async () => {
  await start({ '/sessions': new Error('404: Not Found') })
  assert.match(text(), /Can't reach the sessions backend/)
  await act(async () => root.unmount())
  root = createRoot(box)
  await start({ '/sessions': { sessions: [{ id: SESSIONS[0]?.id, name: 'old', status: 'busy' }] } })
  assert.match(text(), /backend is older than this pane/)
})
