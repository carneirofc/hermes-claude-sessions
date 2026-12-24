/** Who a session is: a stable name and temperament, plus whatever the user changed. */
import { hash, pick } from '../random.ts'
import type { State } from '../states.ts'
import { ARCHETYPES, type Archetype } from './archetypes.ts'
import { FAMILY, GIVEN } from './names.ts'

export interface Custom {
  name?: string
  /** How often the face was rerolled. */
  face?: number
  /** A roster character to show instead of the generated face. */
  look?: string
  archetype?: string
  pinned?: boolean
}

export interface Persona {
  name: string
  archetype: Archetype
  faceSeed: string
  look?: string
}

/** The names of an ID, best first. Only a character whose name is taken moves on from the first. */
function generatedName(id: string, choice: number): string {
  const again = choice ? `-${choice}` : ''
  return `${pick(id, `given${again}`, GIVEN)} ${pick(id, `family${again}`, FAMILY)}`
}

/** Names that differ only in case look the same. */
export const nameKey = (name: string): string => name.trim().toLowerCase()

/** `choice`: which generated name the character has, see `settleNames`. */
export function personaOf(id: string, custom: Custom = {}, choice = 0): Persona {
  return {
    name: custom.name || generatedName(id, choice),
    archetype: ARCHETYPES.find((a) => a.id === custom.archetype) ?? pick(id, 'archetype', ARCHETYPES),
    faceSeed: custom.face ? `${id}#${custom.face}` : id,
    look: custom.look,
  }
}

export interface Facts {
  tool?: string | null
  /** Already readable, e.g. "12 min". Leave out what is not known. */
  for?: string | null
  left?: number | null
  agents?: number | null
}

/** How long one line stays up. */
export const LINE_MS = 75_000

/**
 * The line for this moment. Lines rotate in an order of the session's own, so none comes back
 * before every other one that fits the known facts has been shown.
 */
export function quip(id: string, persona: Persona, state: State, facts: Facts, now: number): string {
  const known: Record<string, unknown> = { ...facts }
  const usable = persona.archetype.lines[state]
    .filter((line) => [...line.matchAll(/\{(\w+)\}/g)].every(([, fact]) => fact && known[fact]))
    .sort((a, b) => hash(id + a) - hash(id + b))
  // Everyone changes lines at a moment of their own.
  const line = usable[Math.floor((now + (hash(id) % (LINE_MS * 97))) / LINE_MS) % usable.length] ?? ''
  return line.replace(/\{(\w+)\}/g, (_, fact: string) => String(known[fact]))
}
