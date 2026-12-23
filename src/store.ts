/** What the user changed, kept in the plugin's own storage. */
import { atom, type PluginContext, type PluginStorage } from '@hermes/plugin-sdk'
import type { Session } from './backend.ts'
import { type Custom, nameKey, personaOf } from './persona/persona.ts'

export interface Settings {
  quips: boolean
  motion: boolean
  finished: boolean
  layout: 'grid' | 'list'
  quickReplies: string[]
}

export const DEFAULTS: Settings = {
  quips: true,
  motion: true,
  finished: true,
  layout: 'grid',
  quickReplies: ['Status?', 'Wrap up and summarise.', 'Commit what you have so far.', 'What are you waiting for?'],
}

/** Characters are small, but sessions come and go for years. */
const MAX_CUSTOM = 300
const MAX_NAMES = 1000

export const $settings = atom<Settings>(DEFAULTS)
export const $custom = atom<Record<string, Custom>>({})
/** Which of its generated names each character has, for everyone seen so far. Oldest first. */
export const $names = atom<Record<string, number>>({})

let storage: PluginStorage | null = null

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}

const savedNames = (): Record<string, number> =>
  Object.fromEntries(
    Object.entries(record(storage?.get<unknown>('names', {}))).filter(
      (entry): entry is [string, number] => Number.isInteger(entry[1]) && (entry[1] as number) >= 0,
    ),
  )

export function loadStore(ctx: Pick<PluginContext, 'storage'>): void {
  storage = ctx.storage
  const saved = record(storage.get<unknown>('settings', {})) as Partial<Settings>
  const replies = Array.isArray(saved.quickReplies) ? saved.quickReplies.filter((r) => typeof r === 'string') : null
  $settings.set({ ...DEFAULTS, ...saved, quickReplies: replies ?? DEFAULTS.quickReplies })
  $custom.set(record(storage.get<unknown>('characters', {})) as Record<string, Custom>)
  $names.set(savedNames())
}

/**
 * Give everyone on screen a name of their own. There are about 6,100 generated names, so two
 * sessions do get the same one. The newcomer yields: whoever was seen first keeps the name, and
 * of two seen together the one that started first. That is remembered for everyone, also for who
 * is not on screen, so nobody is renamed when they come back. A typed name beats a generated one.
 */
export function settleNames(sessions: Session[]): void {
  const custom = $custom.get()
  const typed = new Map(Object.entries(custom).flatMap(([id, c]) => (c.name ? [[nameKey(c.name), id] as const] : [])))
  const nameOf = (id: string, choice: number) => nameKey(personaOf(id, {}, choice).name)
  const displaced = (id: string, choice: number) => !custom[id]?.name && typed.has(nameOf(id, choice))
  const unsettled = (names: Record<string, number>) =>
    sessions.filter(({ id }) => names[id] === undefined || displaced(id, names[id]))
  if (!unsettled($names.get()).length) return

  // Another window may have settled some of them already.
  const names = { ...$names.get(), ...savedNames() }
  const taken = new Set([...typed.keys(), ...Object.entries(names).map(([id, choice]) => nameOf(id, choice))])
  const waiting = unsettled(names).sort(
    (a, b) => (a.startedAt ?? Infinity) - (b.startedAt ?? Infinity) || (a.id < b.id ? -1 : 1),
  )
  for (const { id } of waiting) {
    let choice = 0
    while (choice < 500 && taken.has(nameOf(id, choice))) choice++
    names[id] = choice
    taken.add(nameOf(id, choice))
  }
  const here = new Set(sessions.map((s) => s.id))
  let spare = Object.keys(names).length - MAX_NAMES
  $names.set(Object.fromEntries(Object.entries(names).filter(([id]) => here.has(id) || spare-- <= 0)))
  storage?.set('names', $names.get())
}

export function setSettings(patch: Partial<Settings>): void {
  $settings.set({ ...$settings.get(), ...patch })
  storage?.set('settings', $settings.get())
}

/** Change one character. A patch of null forgets everything the user changed except the pin. */
export function setCustom(id: string, patch: Custom | null): void {
  const { [id]: old = {}, ...rest } = $custom.get()
  const next: Custom = patch ? { ...old, ...patch } : { pinned: old.pinned }
  const kept = Object.fromEntries(Object.entries(next).filter(([, value]) => value)) as Custom
  // Newest last. Past the limit the oldest go first, and pins stay.
  const entries = Object.entries(Object.keys(kept).length ? { ...rest, [id]: kept } : rest)
  let spare = entries.length - MAX_CUSTOM
  $custom.set(Object.fromEntries(entries.filter(([key, c]) => key === id || c.pinned || spare-- <= 0)))
  storage?.set('characters', $custom.get())
}

export const loadSelected = (): string | null => storage?.get<string | null>('selected', null) ?? null
export const saveSelected = (id: string | null): void =>
  id ? storage?.set('selected', id) : storage?.remove('selected')
