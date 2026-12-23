/** Ordering and filtering the cast. */
import type { Session } from './backend.ts'
import { branchName } from './format.ts'
import type { Custom, Persona } from './persona/persona.ts'
import { isBusy, needsYou, STATE_LABELS } from './states.ts'

export const GROUPS = ['all', 'needs', 'busy', 'quiet', 'finished'] as const
export type Group = (typeof GROUPS)[number]

export const GROUP_LABELS: Record<Group, string> = {
  all: 'All',
  needs: 'Needs you',
  busy: 'Busy',
  quiet: 'Quiet',
  finished: 'Finished',
}

export function inGroup(group: Group, { state }: Session): boolean {
  if (group === 'all') return true
  if (group === 'needs') return needsYou(state)
  if (group === 'busy') return isBusy(state) || state === 'queued'
  if (group === 'quiet') return state === 'idle' || state === 'asleep' || state === 'paused'
  return state === 'finished'
}

/** Every word must appear in the character's name, session name, folder, branch or state. */
export function found(search: string, s: Session, persona: Persona): boolean {
  const text = [persona.name, s.name, s.cwd, branchName(s.branch), STATE_LABELS[s.state]].join(' ').toLowerCase()
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word))
}

/** Who needs you comes first, then pins. The rest keep their order, so cards don't jump about. */
export function arrange(sessions: Session[], custom: Record<string, Custom>): Session[] {
  const rank = (s: Session) => (s.state === 'waiting' || s.state === 'error' ? 0 : custom[s.id]?.pinned ? 1 : 2)
  return [...sessions].sort((a, b) => rank(a) - rank(b))
}
