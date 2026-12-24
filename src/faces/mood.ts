/** How each state shows on a face, whoever it belongs to. */
import type { State } from '../states.ts'

export interface Mood {
  eyes: 'open' | 'narrow' | 'closed' | 'happy' | 'startled'
  look: [number, number]
  /** Brow lift, and tilt towards the nose (positive is stern). */
  brow: [number, number]
  mouth: 'smile' | 'flat' | 'open' | 'grit' | 'wavy' | 'slant' | 'tongue' | 'snore'
}

export const MOODS: Record<State, Mood> = {
  working: { eyes: 'open', look: [0, 2], brow: [0, 8], mouth: 'flat' },
  reading: { eyes: 'open', look: [0, 3], brow: [2, -4], mouth: 'flat' },
  editing: { eyes: 'narrow', look: [2, 3], brow: [-1, 14], mouth: 'tongue' },
  running: { eyes: 'open', look: [3, 0], brow: [4, 0], mouth: 'open' },
  building: { eyes: 'narrow', look: [0, 1], brow: [-1, 18], mouth: 'grit' },
  queued: { eyes: 'narrow', look: [-3, -2], brow: [1, -6], mouth: 'slant' },
  waiting: { eyes: 'startled', look: [0, -1], brow: [6, -10], mouth: 'open' },
  idle: { eyes: 'open', look: [0, 0], brow: [1, -3], mouth: 'smile' },
  asleep: { eyes: 'closed', look: [0, 0], brow: [0, -4], mouth: 'snore' },
  paused: { eyes: 'narrow', look: [0, 0], brow: [0, 0], mouth: 'flat' },
  error: { eyes: 'startled', look: [0, 2], brow: [4, -20], mouth: 'wavy' },
  finished: { eyes: 'happy', look: [0, 0], brow: [2, -6], mouth: 'smile' },
}

export const line = (stroke: string, width: number) =>
  ({ fill: 'none', stroke, strokeWidth: width, strokeLinecap: 'round', strokeLinejoin: 'round' }) as const
