import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import type { PluginContext } from '@hermes/plugin-sdk'
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { clearance } from '../src/clearance.ts'
import plugin from '../src/index.tsx'
import { fakeRest } from './fixtures.ts'

const rect = (left: number, top: number, width: number, height: number) => new DOMRect(left, top, width, height)
/** The redesign's cluster in a 1200 px wide window: 7 px from the corner, 48 px tall. */
const CLUSTER = rect(1055, 7, 138, 48)

test('room is only kept where the pane and the window buttons really overlap', () => {
  assert.deepEqual(clearance(rect(820, 7, 373, 800), CLUSTER), { right: 142, height: 48 })
  assert.deepEqual(clearance(rect(820, 0, 380, 800), CLUSTER), { right: 149, height: 55 })
  assert.equal(clearance(rect(0, 7, 380, 800), CLUSTER), null, 'docked left')
  assert.equal(clearance(rect(675, 7, 380, 800), CLUSTER), null, 'ends where the buttons start')
  assert.equal(clearance(rect(820, 400, 380, 400), CLUSTER), null, 'lower down')
  assert.equal(clearance(rect(820, 54.5, 380, 700), CLUSTER), null, 'just below a tab strip')
  assert.equal(clearance(rect(820, 7, 0, 0), CLUSTER), null, 'collapsed')
  assert.equal(clearance(rect(820, 7, 373, 800), null), null, 'no buttons drawn')
})

test('a pane too narrow to fit beside the window buttons starts below them', () => {
  assert.deepEqual(clearance(rect(960, 7, 233, 800), CLUSTER), { below: 48 })
  assert.deepEqual(clearance(rect(1100, 0, 100, 800), CLUSTER), { below: 55 })
})

// -- in the pane ----------------------------------------------------------------

let root: Root
let box: HTMLElement
let cluster: HTMLElement
let pane: DOMRect
const measured = Element.prototype.getBoundingClientRect

beforeEach(() => {
  box = document.createElement('div')
  cluster = document.createElement('div')
  cluster.setAttribute('data-window-controls', '')
  document.body.append(box, cluster)
  document.documentElement.setAttribute('data-window-controls-end', '')
  pane = rect(820, 7, 373, 800)
  Element.prototype.getBoundingClientRect = function () {
    if (this === cluster) return CLUSTER
    return this.classList.contains('cs-root') ? pane : measured.call(this)
  }
  root = createRoot(box)
})
afterEach(async () => {
  await act(async () => root.unmount())
  Element.prototype.getBoundingClientRect = measured
  document.documentElement.removeAttribute('data-window-controls-end')
  box.remove()
  cluster.remove()
})

async function start() {
  let render: (() => ReactNode) | undefined
  plugin.register({
    rest: fakeRest().rest as PluginContext['rest'],
    storage: { get: (_, fallback) => fallback, set: () => {}, remove: () => {} },
    os: { writeClipboard: async () => true },
    register(c) {
      if (c.area === 'panes') render = c.render
      return () => {}
    },
  })
  await act(async () => root.render(render?.()))
  await act(async () => {})
}
const frames = () => act(async () => new Promise((done) => setTimeout(done, 60)))
const shell = () => document.querySelector('.cs-root') as HTMLElement
const kept = () => [shell().classList.contains('cs-clear'), shell().style.getPropertyValue('--cs-clear-right')]

test('the pane makes room, and follows resizing and fullscreen', async () => {
  await start()
  assert.deepEqual(kept(), [true, '142px'])

  pane = rect(700, 7, 300, 800)
  window.dispatchEvent(new Event('resize'))
  await frames()
  assert.deepEqual(kept(), [false, ''])

  pane = rect(820, 7, 373, 800)
  window.dispatchEvent(new Event('resize'))
  await frames()
  assert.deepEqual(kept(), [true, '142px'])

  // Fullscreen: the desktop takes the buttons out and the attribute off.
  cluster.remove()
  document.documentElement.removeAttribute('data-window-controls-end')
  await frames()
  assert.deepEqual(kept(), [false, ''])
})

test('without window buttons nothing is added to the pane', async () => {
  cluster.remove()
  await start()
  assert.deepEqual(kept(), [false, ''])
  assert.equal(shell().getAttribute('style'), null)
})
