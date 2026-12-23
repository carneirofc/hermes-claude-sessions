/** The states the backend reports, and how the pane names them. */

export const STATES = [
  'working',
  'reading',
  'editing',
  'running',
  'building',
  'queued',
  'waiting',
  'idle',
  'asleep',
  'paused',
  'error',
  'finished',
] as const

export type State = (typeof STATES)[number]

export const STATE_LABELS: Record<State, string> = {
  working: 'Working',
  reading: 'Reading',
  editing: 'Editing',
  running: 'Running a command',
  building: 'Building',
  queued: 'Queued for the build slot',
  waiting: 'Waiting for you',
  idle: 'Idle',
  asleep: 'Asleep',
  paused: 'Paused',
  error: 'Error',
  finished: 'Finished',
}

export const isState = (value: unknown): value is State => STATES.includes(value as State)

/** The states that need a person. */
export const needsYou = (state: State): boolean => state === 'waiting' || state === 'error'

export const isBusy = (state: State): boolean =>
  state === 'working' || state === 'reading' || state === 'editing' || state === 'running' || state === 'building'
