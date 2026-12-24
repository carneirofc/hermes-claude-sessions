import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { Face } from '../src/faces/face.tsx'
import { ROSTER } from '../src/faces/roster.tsx'
import { SHAPES, traitsOf } from '../src/faces/traits.ts'
import { ARCHETYPES } from '../src/persona/archetypes.ts'
import { LINE_MS, personaOf, quip } from '../src/persona/persona.ts'
import { STATES } from '../src/states.ts'

const ids = Array.from({ length: 1000 }, (_, i) => `${i.toString(16).padStart(8, '0')}-1111-4222-8333-444455556666`)
const face = (seed: string, state: (typeof STATES)[number] = 'idle', size = 28) =>
  renderToStaticMarkup(<Face seed={seed} state={state} size={size} />)

test('a session always gets the same character', () => {
  for (const id of ids.slice(0, 50)) {
    assert.deepEqual(traitsOf(id), traitsOf(id))
    assert.equal(personaOf(id).name, personaOf(id).name)
    assert.equal(face(id), face(id))
  }
  // Pinned: changing the generator would give everyone a new face.
  const t = traitsOf(ids[0] as string)
  assert.equal(
    [
      t.palette.name,
      t.shape,
      t.eyes,
      t.top,
      personaOf(ids[0] as string).name,
      personaOf(ids[0] as string).archetype.id,
    ].join(),
    'coral,egg,oval,mohawk,Ida Hawthorn,naturalist',
  )
})

test('faces are varied', () => {
  assert.equal(new Set(ids.map((id) => face(id))).size, ids.length)
  const looks = ids.map((id) => {
    const t = traitsOf(id)
    return `${t.palette.name} ${t.shape} ${t.eyes} ${t.top}`
  })
  assert.ok(new Set(looks).size > 970, `${new Set(looks).size} distinct looks`)
  for (const trait of ['shape', 'eyes', 'brows', 'mouth', 'top'] as const) {
    const tally = new Map<string, number>()
    for (const id of ids) {
      const value = String(traitsOf(id)[trait])
      tally.set(value, (tally.get(value) ?? 0) + 1)
    }
    const counts = [...tally.values()]
    assert.ok(Math.max(...counts) < Math.min(...counts) * 3, `${trait} is lopsided: ${counts}`)
  }
  assert.equal(new Set(ids.map((id) => traitsOf(id).shape)).size, Object.keys(SHAPES).length)
})

test('every state has its own expression, even without the corner token', () => {
  for (const id of ids.slice(0, 40)) {
    const bodies = STATES.map((state) => face(id, state).replace(/class="[^"]*"/g, ''))
    assert.equal(new Set(bodies).size, STATES.length)
  }
})

test('a reroll changes the face and nothing else', () => {
  const id = ids[7] as string
  const [before, after] = [personaOf(id), personaOf(id, { face: 1 })]
  assert.notEqual(face(before.faceSeed), face(after.faceSeed))
  assert.equal(before.name, after.name)
  assert.equal(before.archetype, after.archetype)
  assert.equal(personaOf(id, { archetype: 'gone' }).archetype, before.archetype)
})

test('at least ten archetypes, each with enough distinct lines', () => {
  assert.ok(ARCHETYPES.length >= 10)
  const all = ARCHETYPES.flatMap((a) => STATES.flatMap((s) => a.lines[s]))
  assert.equal(new Set(all).size, all.length, 'no line is used twice')
  for (const a of ARCHETYPES) {
    for (const s of STATES) {
      const bare = a.lines[s].filter((l) => !l.includes('{'))
      assert.ok(a.lines[s].length >= 4 && bare.length >= 3, `${a.id} ${s}`)
      for (const line of a.lines[s]) assert.ok(line.length <= 110, `too long: ${line}`)
    }
  }
})

test('a line never uses a fact that is not known', () => {
  for (const id of ids.slice(0, 60)) {
    for (const s of STATES) {
      const p = personaOf(id)
      for (let i = 0; i < 8; i++) {
        const line = quip(id, p, s, {}, i * LINE_MS)
        assert.ok(line && !/[{}]|null|undefined/.test(line), line)
        assert.ok(p.archetype.lines[s].includes(line))
      }
    }
  }
})

test('lines do not repeat until all that fit were shown', () => {
  const id = ids[3] as string
  const p = personaOf(id)
  const facts = { for: '12 min', left: 3, agents: 2, tool: 'Read' }
  const total = p.archetype.lines.working.length
  const seen = Array.from({ length: total }, (_, i) => quip(id, p, 'working', facts, i * LINE_MS))
  assert.equal(new Set(seen).size, total)
  assert.ok(seen.some((l) => l.includes('12 min')))
})

test('the roster has twelve characters with a name and a role of their own', () => {
  assert.equal(ROSTER.length, 12)
  for (const key of ['id', 'name', 'role'] as const) {
    assert.equal(new Set(ROSTER.map((c) => c[key])).size, ROSTER.length, key)
  }
})

test('every roster character has its own expression in every state', () => {
  for (const { id } of ROSTER) {
    const bodies = STATES.map((state) =>
      renderToStaticMarkup(<Face seed="x" look={id} state={state} size={28} />).replace(/class="[^"]*"/g, ''),
    )
    assert.equal(new Set(bodies).size, STATES.length, id)
  }
})

test('a chosen look replaces only the face, and an unknown one falls back to the generated face', () => {
  const id = ids[7] as string
  const chosen = personaOf(id, { look: 'marisol' })
  assert.equal(chosen.look, 'marisol')
  assert.equal(chosen.name, personaOf(id).name)
  assert.equal(chosen.archetype, personaOf(id).archetype)
  assert.equal(renderToStaticMarkup(<Face seed={id} look="gone" state="idle" size={28} />), face(id))
})
