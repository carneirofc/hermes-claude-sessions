/** Turning facts into short text. Nothing here invents a fact. */
import type { Activity, Session, Subagent } from './backend.ts'

export function duration(ms: number): string {
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return 'under a minute'
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`
  const days = Math.floor(hours / 24)
  return days === 1 ? '1 day' : `${days} days`
}

export function ago(at: number | null, now: number): string {
  if (!at) return ''
  return now - at < 60_000 ? 'just now' : `${duration(now - at)} ago`
}

/** Compact age for a corner: 4m, 2h, 3d. */
export function age(at: number | null, now: number): string {
  if (!at) return ''
  const minutes = Math.max(0, Math.floor((now - at) / 60_000))
  if (minutes < 1) return 'now'
  if (minutes < 60) return `${minutes}m`
  return minutes < 1440 ? `${Math.floor(minutes / 60)}h` : `${Math.floor(minutes / 1440)}d`
}

export const clock = (at: string | null): string =>
  at ? new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''

/** The day of an entry: Today, Yesterday, or the date. Empty when it is not known. */
export function dayLabel(at: string | null, now: number): string {
  const day = new Date(at ?? '')
  if (Number.isNaN(day.getTime())) return ''
  const today = new Date(now)
  if (day.toDateString() === today.toDateString()) return 'Today'
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  if (day.toDateString() === yesterday.toDateString()) return 'Yesterday'
  const year = day.getFullYear() === today.getFullYear() ? undefined : 'numeric'
  return day.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year })
}

/** What the list of finished sessions covers. `cut`: it stopped before the time was up. */
export function finishedRange(count: number, hours: number, cut: boolean | undefined): string {
  const range = hours === 1 ? 'last hour' : `last ${hours} hours`
  if (cut) return `latest ${count} in the ${range}`
  return cut === undefined ? `from the ${range}` : range
}

export const tokens = (n: number): string =>
  n < 1000 ? String(n) : n < 1e6 ? `${Math.round(n / 1000)}k` : `${(n / 1e6).toFixed(1)}M`

export const baseName = (path: string): string => path.replace(/\/+$/, '').split('/').pop() || path

/** The folder a session runs in. Null when it is unknown, or only repeats the session's name. */
export function folderName({ name, cwd }: Pick<Session, 'name' | 'cwd'>): string | null {
  const folder = cwd ? baseName(cwd) : null
  return folder === name ? null : folder
}

/** Git calls it HEAD when no branch is checked out. */
export const branchName = (branch: string | null): string | null => (branch === 'HEAD' ? 'detached' : branch)

/** claude-sonnet-4-5-20250929 -> sonnet 4.5 */
export function modelName(model: string): string {
  const short = model.replace(/^claude-/, '').replace(/-20\d{6}$/, '')
  return short.replace(/-(\d+)-(\d+)/, ' $1.$2').replace(/-(\d+)/, ' $1')
}

/** mcp__server__do_thing -> do_thing */
export const toolName = (tool: string): string => tool.split('__').pop() || tool

/** mcp__server__do_thing -> server. Null for built-in tools, and for servers known only by an ID. */
export function toolServer(tool: string): string | null {
  const server = /^mcp__(.+?)__/.exec(tool)?.[1]
  return server && !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(server) ? server : null
}

const target = (what: string): string => (/^[~/][^\s]*$/.test(what) ? baseName(what) : what)

const callText = ({ tool, what }: Activity): string => [toolName(tool), target(what)].filter(Boolean).join(': ')

/** What Claude Code reports when it has nothing more precise to say. */
const GENERIC_WAIT = /^(?:(?:user )?input (?:is )?(?:needed|required)|permission prompt)$/i

/** The reason a session gives for waiting, when it says more than that it waits. */
export const waitReason = ({ waitingFor }: Partial<Session>): string | null =>
  waitingFor && !GENERIC_WAIT.test(waitingFor.trim()) ? waitingFor : null

/** One plain sentence about what a session is doing, from the data alone. */
export function activityText(s: Pick<Session, 'state' | 'activity'> & Partial<Session>, now: number): string {
  const { state, activity } = s
  if (state === 'paused') return 'Frozen until you resume it'
  if (state === 'waiting') {
    const reason = waitReason(s)
    if (reason) return `Needs: ${reason}`
    if (s.question) return s.question
    if (activity?.tool === 'AskUserQuestion') return 'Asked you a question'
    // biome-ignore lint/security/noSecrets: the name of a tool, not a key
    if (activity?.tool === 'ExitPlanMode') return 'Wants its plan approved'
    if (s.waitingFor?.trim().toLowerCase() !== 'permission prompt') return 'Needs your input'
    // With several calls open there is no telling which one it asks about.
    if (!activity?.running || activity.parallel > 1) return 'Needs your permission'
    return `Needs permission: ${callText(activity)}`
  }
  if (state === 'error') return s.error ?? 'The last request failed'
  if (state === 'finished') return s.lastActivity ? `Last active ${ago(s.lastActivity, now)}` : 'No longer running'
  if (activity) {
    const text = callText(activity)
    const others = activity.parallel > 1 ? ` (+${activity.parallel - 1} more)` : ''
    return activity.running ? text + others : `Just finished ${text}`
  }
  if (state === 'queued') return 'In line for the build slot'
  if (state === 'building') return 'Holding the build slot'
  if (state === 'idle' || state === 'asleep')
    return s.lastActivity ? `Quiet for ${duration(now - s.lastActivity)}` : 'Quiet'
  return 'Between tools'
}

/** The facts a quip may use. Unknown ones are left out, so no line can claim them. */
export function quipFacts(s: Pick<Session | Subagent, 'state' | 'since' | 'activity'> & Partial<Session>, now: number) {
  const quiet = s.state === 'idle' || s.state === 'asleep'
  const from = quiet ? s.lastActivity : s.since
  // A tool that has ended no longer has a running time.
  const timed = from && now - from >= 60_000 && (quiet || !s.activity || s.activity.running)
  const left = s.todos ? s.todos.total - s.todos.done : 0
  return {
    tool: s.activity?.running ? toolName(s.activity.tool) : null,
    for: timed ? duration(now - from) : null,
    left: left > 1 ? left : null,
    agents: (s.subagents ?? 0) > 1 ? s.subagents : null,
  }
}
