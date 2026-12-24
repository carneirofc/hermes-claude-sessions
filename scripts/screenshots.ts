/**
 * Render the pane over invented data in headless Chromium.
 *
 *   node scripts/screenshots.ts            everything, into build/shots/
 *   node scripts/screenshots.ts --docs     only the README images, into docs/
 *
 * Uses the system browser: set CHROMIUM if it is not at /usr/bin/chromium.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { chromium, type Page } from 'playwright-core'

const root = join(import.meta.dirname, '..')
const docs = process.argv.includes('--docs')
const out = join(root, docs ? 'docs' : 'build/shots')
const page = join(root, 'build/page')
mkdirSync(out, { recursive: true })
mkdirSync(page, { recursive: true })

await build({
  absWorkingDir: root,
  entryPoints: ['test/page/page.tsx'],
  outdir: page,
  bundle: true,
  format: 'iife',
  jsx: 'automatic',
  alias: { '@hermes/plugin-sdk': './test/sdk.tsx' },
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.ttf': 'dataurl' },
  logLevel: 'warning',
  plugins: [
    {
      // The plugin reads its stylesheets as text; the page's own are real CSS.
      name: 'plugin-css-as-text',
      setup(b) {
        b.onLoad({ filter: /src\/.*\.css$/ }, async ({ path }) => {
          const { readFile } = await import('node:fs/promises')
          return { contents: await readFile(path, 'utf8'), loader: 'text' }
        })
      },
    },
  ],
})
writeFileSync(
  join(page, 'index.html'),
  '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="page.css"><div id="pane"></div><script src="page.js"></script>',
)

const first = (p: Page, name: string) => p.getByRole('button', { name: new RegExp(name) }).first()
const open = (name: string) => async (p: Page) => first(p, `session ${name}`).click()
const select = async (p: Page) => {
  await first(p, 'Message several').click()
  for (const name of ['tide-table', 'recipe-import', 'chess-clock']) await first(p, `session ${name}`).click()
  await p.getByLabel('Message to the selected').fill('Please commit what you have, then stop.')
}

/**
 * What of the pane lies under the window buttons, at every scroll position. Looks from above, so
 * a button that is scrolled out of sight doesn't count.
 */
const covered = (p: Page): Promise<string[]> =>
  p.evaluate(() => {
    const cluster = document.querySelector<HTMLElement>('[data-window-controls]')
    if (!cluster) return []
    const { left, top, right, bottom } = cluster.getBoundingClientRect()
    const found = new Set<string>()
    const look = () => {
      for (let x = left + 1; x < right; x += 3) {
        for (let y = top + 1; y < bottom; y += 3) {
          const hit = document.elementFromPoint(x, y)?.closest('#pane :is(button, input, select, textarea)')
          if (hit) found.add(hit.getAttribute('aria-label') ?? (hit.textContent || hit.tagName))
        }
      }
    }
    cluster.style.pointerEvents = 'none'
    look()
    for (const box of document.querySelectorAll<HTMLElement>('#pane *')) {
      if (box.scrollHeight <= box.clientHeight || getComputedStyle(box).overflowY !== 'auto') continue
      const before = box.scrollTop
      for (let y = 0; y < box.scrollHeight - box.clientHeight; y += 12) {
        box.scrollTop = y
        look()
      }
      box.scrollTop = before
    }
    cluster.style.pointerEvents = ''
    return [...found]
  })

const showAll = async (p: Page) => {
  await open('tide-table')(p)
  await first(p, 'Show all').click()
}
const settings = (p: Page) => p.getByRole('button', { name: 'Settings', exact: true }).click()

interface Shot {
  name: string
  width?: number
  height?: number
  query?: string
  steps?: (p: Page) => Promise<unknown>
  /** Both themes unless the README needs only one. */
  docs?: 'light' | 'dark'
}

const SHOTS: Shot[] = [
  { name: 'faces', width: 1000, height: 100, query: 'faces', docs: 'light' },
  { name: 'roster', width: 1100, height: 100, query: 'roster', docs: 'light' },
  { name: 'cast', docs: 'light' },
  { name: 'cast-wide', width: 800, docs: 'dark' },
  { name: 'cast-list', query: `storage=${encodeURIComponent('{"settings":{"layout":"list"}}')}` },
  { name: 'detail', steps: open('tide-table'), docs: 'light' },
  { name: 'detail-wide', width: 800, steps: open('tide-table'), docs: 'dark' },
  {
    name: 'subagents',
    steps: async (p) => {
      await open('tide-table')(p)
      await first(p, 'Subagents').click()
    },
  },
  {
    name: 'tasks',
    steps: async (p) => {
      await open('tide-table')(p)
      await first(p, 'Tasks').click()
    },
  },
  {
    name: 'editor',
    steps: async (p) => {
      await open('greenhouse')(p)
      await first(p, 'Change name').click()
    },
  },
  { name: 'question', steps: open('greenhouse') },
  { name: 'question-wide', width: 1150, steps: open('greenhouse') },
  {
    name: 'tool-input',
    steps: async (p) => {
      await open('tide-table')(p)
      await p.getByRole('button', { name: 'Input' }).last().click()
    },
  },
  { name: 'markdown', height: 1300, steps: showAll },
  { name: 'markdown-wide', width: 1150, height: 1300, steps: showAll },
  {
    name: 'days',
    steps: async (p) => {
      await open('bicycle-routes')(p)
      await first(p, 'Load older').click()
      await p.getByText('An older remark').scrollIntoViewIfNeeded()
    },
  },
  { name: 'cast-tall', height: 1500 },
  { name: 'finished', steps: open('seed-catalogue') },
  { name: 'broadcast', steps: select },
  {
    name: 'broadcast-confirm',
    steps: async (p) => {
      await select(p)
      await first(p, 'Review').click()
    },
    docs: 'light',
  },
  {
    name: 'broadcast-result',
    query: 'refuse=00000063',
    steps: async (p) => {
      await select(p)
      await first(p, 'Review').click()
      await first(p, 'Send to 3').click()
      await p.getByText('sent').first().waitFor()
    },
  },
  { name: 'settings', steps: settings },
  // With the window buttons in the corner. The run fails if they cover anything clickable.
  { name: 'controls', query: 'controls=classic' },
  { name: 'controls-portal', query: 'controls=portal' },
  { name: 'controls-wide', width: 1150, query: 'controls=portal', steps: open('tide-table') },
  { name: 'controls-tiny', width: 250, query: 'controls=portal' },
  { name: 'controls-detail', query: 'controls=portal', steps: open('tide-table') },
  {
    name: 'controls-editor',
    height: 560,
    query: 'controls=portal',
    steps: async (p) => {
      await open('greenhouse')(p)
      await first(p, 'Change name').click()
    },
  },
  { name: 'controls-settings', height: 320, query: 'controls=portal', steps: settings },
]

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
  args: ['--disable-gpu'],
})

async function take(shot: Shot, theme: 'light' | 'dark'): Promise<void> {
  const p = await browser.newPage({
    viewport: { width: shot.width ?? 380, height: shot.height ?? 900 },
    deviceScaleFactor: docs ? 2 : 1,
    reducedMotion: 'reduce',
    locale: 'en-GB',
    timezoneId: 'UTC',
  })
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await p.goto(`${pathToFileURL(join(page, 'index.html'))}?${theme}&${shot.query ?? ''}`)
  await shot.steps?.(p)
  await p.waitForTimeout(150)
  const file = docs ? `${shot.name}.png` : `${shot.name}-${theme}.png`
  await p.screenshot({ path: join(out, file), fullPage: shot.name === 'faces' || shot.name === 'roster' })
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  if (overflow > 0) errors.push(`${overflow}px of sideways overflow`)
  const under = await covered(p)
  if (under.length) errors.push(`under the window buttons: ${under.join(', ')}`)
  if (errors.length) throw new Error(`${file}: ${errors.join('; ')}`)
  console.log(file)
  await p.close()
}

const jobs = SHOTS.flatMap((shot) =>
  (['light', 'dark'] as const).filter((theme) => !docs || shot.docs === theme).map((theme) => () => take(shot, theme)),
)
try {
  // Several at a time, using at most half of the machine.
  await Promise.all(
    Array.from({ length: Math.min(8, Math.ceil(availableParallelism() / 2)) }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) await job()
    }),
  )
} finally {
  await browser.close()
}
