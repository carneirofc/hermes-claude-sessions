import { atom, host, useValue } from '@hermes/plugin-sdk'
import { createContext, type RefObject, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import { PANE } from '../backend.ts'
import { type Custom, type Persona, personaOf } from '../persona/persona.ts'
import { $custom } from '../store.ts'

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

export function useCharacter(id: string): { persona: Persona; custom: Custom } {
  const custom = useValue($custom)[id] ?? {}
  return { persona: personaOf(id, custom), custom }
}
