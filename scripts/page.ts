/** Bundle the page that the browser checks open: the real plugin over invented data. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const root = join(import.meta.dirname, '..')

/** Builds it into build/`name`/ and gives its address. */
export async function buildPage(name: string): Promise<string> {
  const page = join(root, 'build', name)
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
  return pathToFileURL(join(page, 'index.html')).href
}
