/**
 * Render the pane over invented data in headless Chromium.
 *
 *   node scripts/screenshots.ts            everything, into build/shots/
 *   node scripts/screenshots.ts --docs     only the README images, into docs/
 *
 * Uses the system browser: set CHROMIUM if it is not at /usr/bin/chromium.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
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
  { name: 'settings', steps: (p) => p.getByRole('button', { name: 'Settings', exact: true }).click() },
]

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
  args: ['--disable-gpu'],
})
try {
  for (const shot of SHOTS) {
    for (const theme of ['light', 'dark'] as const) {
      if (docs && shot.docs !== theme) continue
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
      await p.screenshot({ path: join(out, file), fullPage: shot.name === 'faces' })
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      if (overflow > 0) errors.push(`${overflow}px of sideways overflow`)
      if (errors.length) throw new Error(`${file}: ${errors.join('; ')}`)
      console.log(file)
      await p.close()
    }
  }
} finally {
  await browser.close()
}
