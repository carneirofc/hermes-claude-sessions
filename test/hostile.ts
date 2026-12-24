/** What a repository, a web page or a model could put into a session, in every field the pane draws. */
import { ASKING, DETAIL, EVENTS, FINISHED, fakeRest, SESSIONS } from './fixtures.ts'

/** Every payload holds this, so a check can tell that it really was on screen. */
export const MARK = 'pwned'
const CALL = `document.title='${MARK}';alert('${MARK}')`
const AWAY = `https://${MARK}.invalid`

export const PAYLOADS: Record<string, string> = {
  script: `<script>${CALL}</script>`,
  'closes-style': `</style></title></textarea><script>${CALL}</script>`,
  handlers: `<img src=x onerror="${CALL}"><svg onload="${CALL}"><details open ontoggle="${CALL}">`,
  attribute: `" onmouseover="${CALL}" autofocus onfocus="${CALL}" x="' onclick='${CALL}`,
  frames: `<iframe srcdoc="<script>parent.${CALL}</script>"></iframe><object data="${AWAY}/o"></object>`,
  loads: `<link rel=stylesheet href=${AWAY}/a.css><style>@import url(${AWAY}/b.css);</style><video src=${AWAY}/v>`,
  css: `red;background:url(${AWAY}/c.png)} *{background-image:url('${AWAY}/d.png')}`,
  'markdown-links': `[${MARK}](javascript:${CALL}) [b](data:text/html,<script>${CALL}</script>) <javascript:${CALL}> [c][1]\n\n[1]: javascript:${CALL}`,
  'markdown-images': `![${MARK}](${AWAY}/a.png) ![b](data:image/svg+xml,<svg/onload=${CALL}>) [![c](${AWAY}/c.png)](${AWAY})`,
  'markdown-blocks': `# <img src=x onerror=${CALL}>\n\n| <b>${MARK}</b> | [a](javascript:${CALL}) |\n|---|---|\n| <script>${CALL}</script> | ![x](${AWAY}/t.png) |\n\n\`\`\`html" onclick="${CALL}\n<script>${CALL}</script>\n\`\`\`\n\n- [ ] <img src=${AWAY}/l.png>`,
  url: `${AWAY}/?q="><script>${CALL}</script>`,
  bidi: `\u202e\u2066${MARK}\u202b\u200f\u2067 gnp.exe \u0000\u0007\u001b[31m\u2028\ufeff`,
  long: MARK.repeat(3000),
  'long-marks': `${MARK} ${'*_`[(<'.repeat(1500)}`,
  prototype: '__proto__ constructor pwned',
}

/** Fields that the backend picks from a fixed set, or makes itself. */
const FIXED = new Set(['id', 'state', 'status', 'kind', 'ref', 'at', 'build'])

/** The same data with every other text replaced. A field that is added later is covered as well. */
function poison<T>(value: T, payload: string, key = ''): T {
  if (typeof value === 'string') return (FIXED.has(key) ? value : payload) as T
  if (Array.isArray(value)) return value.map((v) => poison(v, payload, key)) as T
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, poison(v, payload, k)])) as T
}

/** The machine of the fixtures, taken over. `broken`: every answer is an error that says so. */
export function hostileRest(payload: string, broken: boolean) {
  const [first, second] = SESSIONS
  if (!first || !second) throw new Error('The fixtures have no sessions')
  const mcp = { tool: `mcp__${payload}__${payload}`, what: payload, startedAt: null, running: true, parallel: 1 }
  const planner = { ...second, id: second.id.replace(/^0+/, '9'), waitingFor: 'permission prompt', activity: mcp }
  const sessions = [
    ...SESSIONS.map((s) => ({ ...poison(s, payload), cwd: `/work/${payload}` })),
    { ...poison(planner, payload), waitingFor: planner.waitingFor, question: null, activity: mcp },
  ]
  const failure = EVENTS.slice(0, 1).map((e) => ({ ...e, id: 'failure', ref: '1.0', kind: 'error' as const }))
  const fail = new Error(payload)
  return fakeRest(
    broken
      ? [['/', fail]]
      : [
          ['/pause', fail],
          [`${first.id}/message`, fail],
          [
            '/detail',
            (path: string) => ({
              ...poison(DETAIL, payload),
              asking: path.includes(planner.id) ? { kind: 'plan', plan: payload } : poison(ASKING, payload),
            }),
          ],
          ['/events', { events: poison([...failure, ...EVENTS], payload), older: 100 }],
          ['/entry', { text: `${payload}\n${payload}`, truncated: true }],
          ['/finished', { sessions: poison(FINISHED, payload), hours: 48, cut: true }],
          // The backend only sends fixed sentences here, so this one is never long.
          ['/sessions', { api: 2, sessions, warning: payload.slice(0, 200) }],
        ],
  )
}
