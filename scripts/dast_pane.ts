/**
 * Walk through every view of the pane in Chrome, over sessions that hold hostile text everywhere.
 *
 *   node scripts/dast_pane.ts    needs Chromium, see screenshots.ts. Pictures go to build/dast/pane/
 *
 * Fails when a script runs, a dialog or window opens, anything but the page itself is requested,
 * or an element or attribute appears that the pane does not draw.
 */
import { mkdirSync, rmSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { chromium, type Page } from 'playwright-core'
import { MARK, PAYLOADS } from '../test/hostile.ts'
import { buildPage } from './page.ts'

const out = join(import.meta.dirname, '../build/dast/pane')
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
const address = await buildPage('hostile')
const folder = address.slice(0, address.lastIndexOf('/') + 1)

/** All that the pane draws. Anything else came out of the text. */
const ELEMENTS =
  'blockquote button circle code dd defs div dl dt ellipse em fieldset footer g h2 h3 h4 header hr i input label li nav ol option p path pre rect section select span strong style svg table tbody td textarea th thead tr ul'
const ATTRIBUTES = 'href src srcset srcdoc action formaction data poster background ping'

/** What is wrong with the page as it is now. */
const inspect = (p: Page): Promise<string[]> =>
  p.evaluate(
    ({ elements, attributes, mark }) => {
      const found: string[] = []
      const known = new Set(elements.split(' '))
      const loading = new Set(attributes.split(' '))
      for (const el of document.querySelectorAll('#pane *')) {
        const tag = el.localName
        if (!known.has(tag)) found.push(`<${tag}> appeared`)
        if (tag === 'style' && el.textContent?.includes(mark)) found.push('text got into a stylesheet')
        for (const { name, value } of el.attributes) {
          if (loading.has(name) || name.startsWith('on')) found.push(`<${tag} ${name}> appeared`)
          if (name === 'style' && /url\(|pwned/i.test(value)) found.push(`style="${value.slice(0, 80)}"`)
        }
      }
      // The page itself: one stylesheet, one script, and the pane.
      const around = document.querySelectorAll('html > :not(head, body), head > *, body > *').length
      if (around !== 4) found.push(`${around} elements around the pane instead of 4`)
      if (document.title) found.push(`a script ran: the title is ${document.title}`)
      const wide = document.documentElement.scrollWidth - innerWidth
      if (wide > 0) found.push(`${wide}px of sideways overflow`)
      if (!document.getElementById('pane')?.outerHTML.includes(mark)) found.push('no hostile text in this view')
      return [...new Set(found)]
    },
    { elements: ELEMENTS, attributes: ATTRIBUTES, mark: MARK },
  )

type Look = (view: string) => Promise<void>
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })

async function detail(p: Page, look: Look): Promise<void> {
  await look('detail')
  const closed = p.locator('.cs-more[aria-expanded=false]')
  while (await closed.count()) await closed.first().click()
  await look('expanded')
  await button(p, 'Load older').click()
  await look('older')
  await p.getByRole('button', { name: /^Tasks/ }).click()
  await look('tasks')
  await p.getByRole('button', { name: /^Subagents/ }).click()
  await look('subagents')
  await button(p, 'Change name, face or temperament').click()
  await look('editor')
}

async function walk(p: Page, look: Look): Promise<void> {
  await look('cards')
  await p.getByLabel('Search sessions').fill(MARK)
  await look('search')
  await button(p, 'Show as a list').click()
  await look('list')

  // Waiting with a question, waiting with a plan, building, failed, and finished.
  const kinds = { question: '.cs-is-waiting', building: '.cs-is-building', error: '.cs-is-error' }
  for (const [name, selector] of Object.entries(kinds)) {
    await p.locator(`.cs-row${selector}`).first().click()
    await detail(p, (view) => look(`${name}-${view}`))
    if (name === 'building') {
      await button(p, 'Pause').click()
      await look('pause-confirm')
      await p.getByRole('dialog').getByRole('button', { name: 'Pause' }).click()
    }
    await button(p, 'Back to everyone').click()
  }
  await p.locator('.cs-row.cs-is-waiting').last().click()
  await look('plan')
  await button(p, 'Back to everyone').click()
  await p.locator('.cs-finished .cs-row').first().click()
  await look('finished')
  await button(p, 'Back to everyone').click()

  await button(p, 'Message several sessions').click()
  for (const row of (await p.locator('.cs-row:enabled').all()).slice(0, 3)) await row.click()
  await p.getByLabel('Message to the selected sessions').fill(MARK)
  await button(p, 'Review').click()
  await look('broadcast-confirm')
  await p
    .getByRole('dialog')
    .getByRole('button', { name: /^Send to/ })
    .click()
  await p.locator('.cs-outcomes').waitFor()
  await look('broadcast-result')
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
  args: ['--disable-gpu'],
})
const problems: string[] = []
let looks = 0

async function run(name: string, width: number, broken = false): Promise<void> {
  const p = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
  p.setDefaultTimeout(5000)
  const title = `${name}-${width}${broken ? '-broken' : ''}`
  const report = (view: string, what: string) => problems.push(`${title} ${view}: ${what}`)
  let view = 'start'
  p.on('dialog', (d) => {
    report(view, `a dialog opened: ${d.message()}`)
    void d.dismiss()
  })
  p.on('popup', () => report(view, 'a window opened'))
  p.on('pageerror', (e) => report(view, `error: ${e.message}`))
  // Nothing may leave, and what tries is a finding. Fonts are data in the page's own stylesheet.
  await p.route('**', (route) => {
    const url = route.request().url()
    if (url.startsWith(folder)) return route.continue()
    report(view, `requested ${url.slice(0, 120)}`)
    return route.abort()
  })
  // As long as the settings allow.
  const settings = JSON.stringify({ settings: { quickReplies: [PAYLOADS[name]?.slice(0, 500)] } })
  const look: Look = async (next) => {
    view = next
    await p.waitForTimeout(60)
    for (const what of await inspect(p)) report(view, what)
    looks++
  }
  try {
    await p.goto(`${address}?dark&hostile=${name}&storage=${encodeURIComponent(settings)}${broken ? '&broken' : ''}`)
    await p.locator('.cs-root').waitFor()
    if (broken) await look('broken')
    else if (width > 680) {
      await p.locator('.cs-is-waiting').first().click()
      await detail(p, look)
    } else await walk(p, look)
  } catch (e) {
    report(view, `the walk stopped: ${(e as Error).message.split('\n')[0]}`)
  }
  await p.screenshot({ path: join(out, `${title}.png`) })
  await p.close()
}

const jobs = Object.keys(PAYLOADS).flatMap((name) => [
  () => run(name, 380),
  () => run(name, 1150),
  () => run(name, 380, true),
])
try {
  await Promise.all(
    Array.from({ length: Math.min(8, Math.ceil(availableParallelism() / 2)) }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) await job()
    }),
  )
} finally {
  await browser.close()
}
console.log(`${looks} looks with ${Object.keys(PAYLOADS).length} kinds of hostile text, ${problems.length} problems`)
if (problems.length) {
  console.error(problems.join('\n'))
  process.exitCode = 1
}
