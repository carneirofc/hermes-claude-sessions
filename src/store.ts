/** What the user changed, kept in the plugin's own storage. */
import { atom, type PluginContext, type PluginStorage } from '@hermes/plugin-sdk'
import type { Custom } from './persona/persona.ts'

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

export const $settings = atom<Settings>(DEFAULTS)
export const $custom = atom<Record<string, Custom>>({})

let storage: PluginStorage | null = null

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}

export function loadStore(ctx: Pick<PluginContext, 'storage'>): void {
  storage = ctx.storage
  const saved = record(storage.get<unknown>('settings', {})) as Partial<Settings>
  const replies = Array.isArray(saved.quickReplies) ? saved.quickReplies.filter((r) => typeof r === 'string') : null
  $settings.set({ ...DEFAULTS, ...saved, quickReplies: replies ?? DEFAULTS.quickReplies })
  $custom.set(record(storage.get<unknown>('characters', {})) as Record<string, Custom>)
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
