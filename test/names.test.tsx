import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { normalise, type Session } from '../src/backend.ts'
import { nameKey, personaOf } from '../src/persona/persona.ts'
import { $custom, $names, loadStore, setCustom, settleNames } from '../src/store.ts'

let saved: Map<string, unknown>
let writes: number
const storage = {
  get: <T,>(key: string, fallback: T) => (saved.has(key) ? (saved.get(key) as T) : fallback),
  set: (key: string, value: unknown) => {
    writes++
    saved.set(key, structuredClone(value))
  },
  remove: (key: string) => void saved.delete(key),
}
const reload = () => loadStore({ storage })
beforeEach(() => {
  saved = new Map()
  writes = 0
  reload()
})

const name = (id: string) => personaOf(id, $custom.get()[id], $names.get()[id]).name
const session = (id: string, startedAt = 0): Session => normalise({ id, startedAt })

/** Invented IDs that share a generated name, found by trying. */
function namesakes(count: number): string[] {
  const seen = new Map<string, string[]>()
  for (let i = 0; ; i++) {
    const id = `${i.toString(16).padStart(8, '0')}-2222-4333-8444-555566667777`
    const list = seen.get(personaOf(id).name) ?? []
    list.push(id)
    if (list.length === count) return list
    seen.set(personaOf(id).name, list)
  }
}
const [a, b, c] = namesakes(3) as [string, string, string]

test('of two with the same name, the one that started later gets another', () => {
  settleNames([session(b, 200), session(a, 100), session(c, 300)])
  assert.equal(name(a), personaOf(a).name)
  assert.equal(new Set([a, b, c].map(name)).size, 3)
})

test('nobody is renamed when others come and go, or after a reload', () => {
  settleNames([session(b, 200)])
  const first = name(b)
  // The older one turns up later. Who is known already keeps the name.
  settleNames([session(a, 100), session(b, 200)])
  assert.equal(name(b), first)
  const second = name(a)
  assert.notEqual(second, first)
  settleNames([session(a, 100)])
  assert.equal(name(a), second, 'the other one left')
  settleNames([session(c, 300)])
  reload()
  settleNames([session(c, 300), session(b, 200), session(a, 100)])
  assert.deepEqual([name(a), name(b)], [second, first])
  assert.equal(new Set([a, b, c].map(name)).size, 3)
})

test('a typed name always wins, and the character that had it yields for good', () => {
  settleNames([session(a), session(b)])
  const [wanted, other] = [name(b), name(a)]
  setCustom(a, { name: wanted.toUpperCase() })
  settleNames([session(a), session(b)])
  assert.equal(name(a), wanted.toUpperCase())
  const yielded = name(b)
  assert.notEqual(nameKey(yielded), nameKey(wanted))
  setCustom(a, null)
  settleNames([session(a), session(b)])
  assert.deepEqual([name(a), name(b)], [other, yielded])
})

test('two typed names may be the same', () => {
  setCustom(a, { name: 'Twin' })
  setCustom(b, { name: 'Twin' })
  settleNames([session(a), session(b)])
  assert.deepEqual([name(a), name(b)], ['Twin', 'Twin'])
})

test('nothing is written while nobody new appears', () => {
  settleNames([session(a), session(b)])
  const before = writes
  settleNames([session(b), session(a)])
  settleNames([session(a)])
  assert.equal(writes, before)
})

test('another window with the same storage is respected', () => {
  settleNames([session(a)])
  saved.set('names', { ...(saved.get('names') as object), [b]: 4 })
  settleNames([session(a), session(b)])
  assert.equal(name(b), personaOf(b, {}, 4).name)
})

test('the memory is bounded, survives junk, and keeps who is on screen', () => {
  saved.set('names', { [a]: 'x', [b]: -1, [c]: 1.5 })
  reload()
  assert.deepEqual($names.get(), {})
  settleNames([session(a)])
  for (let i = 0; i < 40; i++) {
    settleNames([session(a), ...Array.from({ length: 50 }, (_, n) => session(`${i}-${n}`))])
  }
  const kept = Object.keys($names.get())
  assert.ok(kept.length <= 1000 && kept.includes(a), String(kept.length))
})

test('a full screen of sessions has no name twice', () => {
  const all = Array.from({ length: 300 }, (_, i) => session(`${i}-full-screen`, i))
  settleNames(all)
  assert.equal(new Set(all.map((s) => name(s.id))).size, 300)
})
