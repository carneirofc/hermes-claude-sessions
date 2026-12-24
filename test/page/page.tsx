/** The page the screenshots are taken from: the real plugin over invented data. */
import '@vscode/codicons/dist/codicon.css'
import './page.css'
import type { PluginContext } from '@hermes/plugin-sdk'
import { createRoot } from 'react-dom/client'
import { Face } from '../../src/faces/face.tsx'
import faces from '../../src/faces/faces.css'
import { ROSTER } from '../../src/faces/roster.tsx'
import plugin from '../../src/index.tsx'
import { STATE_LABELS, STATES } from '../../src/states.ts'
import { fakeRest, NOW } from '../fixtures.ts'
import { hostileRest, PAYLOADS } from '../hostile.ts'

Date.now = () => NOW
const query = new URLSearchParams(location.search)
document.documentElement.classList.toggle('dark', query.has('dark'))
const controls = query.get('controls')
if (controls) {
  // The window buttons as the desktop draws them: classic, or `portal` for the redesign.
  document.documentElement.setAttribute('data-window-controls-end', '')
  document.documentElement.dataset.shell = controls
  const cluster = document.createElement('div')
  cluster.setAttribute('data-window-controls', '')
  for (const name of ['chrome-minimize', 'chrome-maximize', 'chrome-close']) {
    cluster.append(Object.assign(document.createElement('i'), { className: `codicon codicon-${name}` }))
  }
  document.body.append(cluster)
}
const root = createRoot(document.getElementById('pane') as HTMLElement)

const seeds = Array.from({ length: 40 }, (_, i) => `sample-${i}`)

if (query.has('roster')) {
  root.render(
    <div className="sheet">
      <style>{faces}</style>
      <h2>The roster in every state</h2>
      {ROSTER.map(({ id }) => (
        <div key={id}>
          {STATES.map((state) => (
            <figure key={state}>
              <Face seed={id} look={id} state={state} size={72} />
              <figcaption>{STATE_LABELS[state].replace(' for the build slot', '')}</figcaption>
            </figure>
          ))}
        </div>
      ))}
      <h2>At 28 pixels</h2>
      <div>
        {ROSTER.map(({ id }) => (
          <Face key={id} seed={id} look={id} state="idle" size={28} />
        ))}
      </div>
    </div>,
  )
} else if (query.has('faces')) {
  root.render(
    <div className="sheet">
      <style>{faces}</style>
      <h2>Forty sessions</h2>
      <div>
        {seeds.map((seed) => (
          <Face key={seed} seed={seed} state="idle" size={82} />
        ))}
      </div>
      <h2>The same at 28 pixels</h2>
      <div>
        {seeds.slice(0, 22).map((seed) => (
          <Face key={seed} seed={seed} state="idle" size={28} />
        ))}
      </div>
      <h2>Every state</h2>
      {[3, 14, 21].map((n) => (
        <div key={n}>
          {STATES.map((state) => (
            <figure key={state}>
              <Face seed={`sample-${n}`} state={state} size={64} />
              <figcaption>{STATE_LABELS[state].replace(' for the build slot', '')}</figcaption>
            </figure>
          ))}
        </div>
      ))}
    </div>,
  )
} else {
  const payload = PAYLOADS[query.get('hostile') ?? '']
  const refuse = query.get('refuse')
  const { rest } = payload
    ? hostileRest(payload, query.has('broken'))
    : fakeRest(refuse === null ? [] : [[refuse, new Error('This session is paused.')]])
  const storage = new Map<string, unknown>(Object.entries(JSON.parse(query.get('storage') ?? '{}')))
  plugin.register({
    rest: rest as PluginContext['rest'],
    storage: {
      get: (key, fallback) => (storage.has(key) ? storage.get(key) : fallback) as typeof fallback,
      set: (key, value) => void storage.set(key, value),
      remove: (key) => void storage.delete(key),
    },
    os: { writeClipboard: async () => true },
    register(c) {
      if (c.area === 'panes') root.render(c.render?.())
      return () => {}
    },
  })
}
