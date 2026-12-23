/**
 * Bundle src/ into the single file Hermes Desktop loads.
 *
 *   node scripts/build.ts          plugin/desktop/plugin.js
 *   node scripts/build.ts --tests  also build/test/*.test.js, with a stand-in for the SDK
 *
 * The desktop only lets a plugin import the SDK and React, so any other import fails the build.
 */
import { readdirSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { type BuildOptions, build } from 'esbuild'

const root = join(import.meta.dirname, '..')
const ALLOWED = ['@hermes/plugin-sdk', 'react', 'react/jsx-runtime']

const common: BuildOptions = {
  absWorkingDir: root,
  bundle: true,
  format: 'esm',
  target: 'es2022',
  jsx: 'automatic',
  loader: { '.css': 'text' },
  logLevel: 'warning',
}

const { metafile } = await build({
  ...common,
  entryPoints: ['src/index.tsx'],
  outfile: 'plugin/desktop/plugin.js',
  platform: 'browser',
  external: ALLOWED,
  charset: 'utf8',
  legalComments: 'none',
  banner: { js: '// Claude Sessions for Hermes Desktop. Built from src/ by scripts/build.ts. Do not edit.' },
  metafile: true,
})
const imports = Object.values(metafile.outputs).flatMap((o) => o.imports.map((i) => i.path))
const forbidden = imports.filter((path) => !ALLOWED.includes(path))
if (forbidden.length) throw new Error(`The desktop would refuse these imports: ${forbidden.join(', ')}`)
console.log(
  `plugin/desktop/plugin.js ${Math.round((await stat(join(root, 'plugin/desktop/plugin.js'))).size / 1024)} KB`,
)

if (process.argv.includes('--tests')) {
  await build({
    ...common,
    entryPoints: readdirSync(join(root, 'test'))
      .filter((f) => /\.test\.tsx?$/.test(f))
      .map((f) => `test/${f}`),
    outdir: 'build/test',
    platform: 'node',
    packages: 'external',
    alias: { '@hermes/plugin-sdk': './test/sdk.tsx' },
    define: { 'process.env.NODE_ENV': '"test"' },
  })
}
