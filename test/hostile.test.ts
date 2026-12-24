import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalise } from '../src/backend.ts'
import { hostileRest, MARK, PAYLOADS } from './hostile.ts'

test('a session name is never empty and never huge', () => {
  assert.equal(normalise({ id: 'x', name: 'n'.repeat(5000) }).name.length, 200)
  assert.equal(normalise({ id: 'x', name: 'tide-table' }).name, 'tide-table')
  assert.equal(normalise({ id: 'x' }).name, 'Unnamed session')
})

test('the hostile data reaches every text of a session', async () => {
  const { rest } = hostileRest(PAYLOADS.script ?? '', false)
  const { sessions } = (await rest('/sessions')) as { sessions: Record<string, unknown>[] }
  for (const key of ['name', 'cwd', 'branch', 'model']) assert.match(String(sessions[0]?.[key]), new RegExp(MARK), key)
  const { asking } = (await rest('/sessions/x/detail')) as { asking: unknown }
  assert.doesNotMatch(JSON.stringify(asking), /Humidity/)
})
