/**
 * Check that Hermes still exports everything the built pane imports from its SDK.
 *
 *   node scripts/check-sdk.ts            against the main branch on GitHub
 *   node scripts/check-sdk.ts ~/hermes   against a local checkout of hermes-agent
 *
 * The desktop refuses the whole plugin over one missing export, and the type declarations in
 * types/ are written by hand, so neither the compiler nor the tests would notice.
 */
import { readFile } from 'node:fs/promises'
import { join, posix } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const SDK = 'apps/desktop/src/sdk/index.ts'
const RAW = 'https://raw.githubusercontent.com/NousResearch/hermes-agent/main'
const checkout = process.argv[2]

/** Seconds before each retry. All files share them, so the check stays well inside the job's 5 minutes. */
const WAITS = [2, 5, 15, 30]
const LONGEST = 30

async function source(path: string): Promise<string> {
  if (checkout) return readFile(join(checkout, path), 'utf8')
  const url = `${RAW}/${path}`
  for (;;) {
    let problem: string
    let after = ''
    let retry = true
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
      if (response.ok) return await response.text()
      problem = `${response.status}`
      after = response.headers.get('retry-after') ?? ''
      retry = response.status === 429 || response.status >= 500
    } catch (e) {
      problem = String((e as Error).cause ?? e)
    }
    const wait = retry && WAITS.shift()
    if (!wait) throw new Error(`${problem} for ${url}`)
    // Retry-After is a number of seconds or a date.
    const asked = Number(after) || (Date.parse(after) - Date.now()) / 1000 || 0
    const seconds = Math.min(Math.max(wait, asked), LONGEST)
    console.warn(`${problem} for ${url}, trying again in ${Math.round(seconds)} s`)
    await sleep(seconds * 1000)
  }
}

/** "a, type B, c as d" -> the names on the chosen side of "as", without types. */
const names = (list: string, side: 'before' | 'after'): string[] =>
  list
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item && !item.startsWith('type '))
    .map((item) => item.split(/\s+as\s+/).at(side === 'before' ? 0 : -1) as string)

async function exportsOf(path: string): Promise<string[]> {
  const code = (await source(path)).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const found = [...code.matchAll(/^export\s*\{([^}]*)\}/gm)].flatMap(([, list]) => names(list ?? '', 'after'))
  for (const [, name] of code.matchAll(/^export\s+(?:async\s+)?(?:const|let|function|class)\s+([\w$]+)/gm)) {
    found.push(name as string)
  }
  for (const [, from] of code.matchAll(/^export\s*\*\s*from\s*'(\.[^']+)'/gm)) {
    found.push(...(await exportsOf(`${posix.join(posix.dirname(path), from as string)}.ts`)))
  }
  return found
}

const bundle = await readFile(join(import.meta.dirname, '../plugin/desktop/plugin.js'), 'utf8')
const wanted = [...bundle.matchAll(/^import\s*\{([^}]*)\}\s*from\s*"@hermes\/plugin-sdk"/gm)].flatMap(([, list]) =>
  names(list ?? '', 'before'),
)
const unique = [...new Set(wanted)].sort()
if (!unique.length) throw new Error('No SDK imports found in plugin/desktop/plugin.js: has the build output changed?')

const offered = new Set(await exportsOf(SDK))
const missing = unique.filter((name) => !offered.has(name))
if (missing.length) throw new Error(`Hermes no longer exports: ${missing.join(', ')}`)
console.log(`All ${unique.length} SDK imports exist: ${unique.join(', ')}`)
