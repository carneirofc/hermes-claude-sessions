import { atom, host, useValue } from '@hermes/plugin-sdk'
import {
  type CSSProperties,
  createContext,
  type RefObject,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react'
import { PANE } from '../backend.ts'
import { clearance } from '../clearance.ts'
import { type Custom, type Persona, personaOf } from '../persona/persona.ts'
import { $custom, $names } from '../store.ts'

/** The clock every age and quip reads, so one tick updates them together. */
export const Now = createContext(0)
export const useNow = (): number => useContext(Now)

export function useClock(running: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!running) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 10_000)
    return () => clearInterval(timer)
  }, [running])
  return now
}

const ALWAYS = atom(true)

const watchPage = (cb: () => void) => {
  document.addEventListener('visibilitychange', cb)
  return () => document.removeEventListener('visibilitychange', cb)
}

/** False while the pane is behind another tab, collapsed, or the window is hidden. */
export function useOnScreen(): boolean {
  const pane = useValue(host.paneVisibility?.(PANE) ?? ALWAYS)
  const page = useSyncExternalStore(watchPage, () => document.visibilityState !== 'hidden')
  return pane && page
}

export function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [ref])
  return width
}

function measureClearance(pane: HTMLElement): string {
  const controls = document.querySelector('[data-window-controls]')
  if (!controls) return ''
  const box = pane.getBoundingClientRect()
  const clear = clearance(box, controls.getBoundingClientRect())
  if (!clear) return ''
  // The app can be zoomed with CSS, and then its own pixels are not the measured ones.
  const zoom = (pane.offsetWidth && box.width / pane.offsetWidth) || 1
  return Object.entries(clear)
    .map(([key, value]) => `${key}:${Math.ceil(value / zoom)}`)
    .join()
}

/** Room for the window buttons, as a class and style for the pane's root. Empty when they don't overlap. */
export function useClearance(ref: RefObject<HTMLElement | null>): { className: string; style?: CSSProperties } {
  const [clear, setClear] = useState('')

  // After every render too, because a pane can move without changing its size.
  useLayoutEffect(() => {
    if (ref.current) setClear(measureClearance(ref.current))
  })

  useEffect(() => {
    const pane = ref.current
    if (!pane) return
    let frame = 0
    // One frame later, so the desktop has finished what it was changing.
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setClear(measureClearance(pane)))
    }
    const size = new ResizeObserver(measure)
    size.observe(pane)
    // The desktop marks <html> when the buttons come and go, as in fullscreen.
    const marks = new MutationObserver(measure)
    marks.observe(document.documentElement, { attributes: true })
    // A pane that slides in has its final place only at the end.
    const events = ['resize', 'transitionend', 'animationend'] as const
    for (const name of events) window.addEventListener(name, measure)
    return () => {
      cancelAnimationFrame(frame)
      size.disconnect()
      marks.disconnect()
      for (const name of events) window.removeEventListener(name, measure)
    }
  }, [ref])

  if (!clear) return { className: '' }
  const room = Object.fromEntries(clear.split(',').map((part) => part.split(':')))
  if (room.below) return { className: '', style: { paddingTop: `${room.below}px` } }
  return {
    className: ' cs-clear',
    style: { '--cs-clear-right': `${room.right}px`, '--cs-clear-height': `${room.height}px` } as CSSProperties,
  }
}

export function useCharacter(id: string): { persona: Persona; custom: Custom } {
  const custom = useValue($custom)[id] ?? {}
  const choice = useValue($names)[id]
  return { persona: personaOf(id, custom, choice), custom }
}
