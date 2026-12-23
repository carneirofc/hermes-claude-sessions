/**
 * A stand-in for `@hermes/plugin-sdk`: enough to run the plugin in tests and in the
 * screenshot page. Class names are the harness's own; the real app brings its styles.
 */
import {
  type ComponentProps,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'

export interface TestAtom<T> {
  get(): T
  set(value: T): void
  listen(cb: (value: T) => void): () => void
  subscribe(cb: (value: T) => void): () => void
}

export function atom<T>(initial: T): TestAtom<T> {
  let value = initial
  const listeners = new Set<(value: T) => void>()
  const listen = (cb: (value: T) => void) => {
    listeners.add(cb)
    return () => void listeners.delete(cb)
  }
  return {
    get: () => value,
    set(next) {
      value = next
      for (const cb of listeners) cb(value)
    },
    listen,
    subscribe(cb) {
      cb(value)
      return listen(cb)
    },
  }
}

export const useValue = <T,>(a: TestAtom<T>): T => useSyncExternalStore(a.listen, a.get, a.get)

export const notices: { kind?: string; title?: string; message: string }[] = []
export const paneVisible = atom(true)
export const host = {
  notify: (n: { kind?: string; title?: string; message: string }) => void notices.push(n),
  notifyError: (error: unknown, title: string) =>
    void notices.push({ kind: 'error', title, message: (error as Error).message }),
  revealPane: () => {},
  paneVisibility: () => paneVisible,
}
export const PALETTE_AREA = 'palette'

// -- a tiny query client ------------------------------------------------------

const refetchers = new Set<{ key: string; run: () => Promise<void> }>()
export const queryClient = {
  async invalidateQueries({ queryKey }: { queryKey: readonly unknown[] }) {
    const prefix = JSON.stringify(queryKey).slice(0, -1)
    await Promise.all([...refetchers].filter((r) => r.key.startsWith(prefix)).map((r) => r.run()))
  },
}

export function useQuery<T>(o: {
  queryKey: readonly unknown[]
  queryFn: () => Promise<T>
  refetchInterval?: number | false
  enabled?: boolean
}) {
  const [state, setState] = useState<{ data?: T; error: unknown; isLoading: boolean }>({ error: null, isLoading: true })
  const fn = useRef(o.queryFn)
  fn.current = o.queryFn
  const run = useCallback(async () => {
    try {
      const data = await fn.current()
      setState({ data, error: null, isLoading: false })
    } catch (error) {
      setState((old) => ({ ...old, error, isLoading: false }))
    }
  }, [])
  const key = JSON.stringify(o.queryKey)
  const enabled = o.enabled !== false
  useEffect(() => {
    if (!enabled) return
    const entry = { key, run }
    refetchers.add(entry)
    void run()
    const timer = o.refetchInterval ? setInterval(run, o.refetchInterval) : undefined
    return () => {
      refetchers.delete(entry)
      clearInterval(timer)
    }
  }, [key, enabled, o.refetchInterval, run])
  return state
}

// -- components ---------------------------------------------------------------

export function Button({
  variant = 'default',
  size = 'default',
  loading,
  className = '',
  disabled,
  ...props
}: ComponentProps<'button'> & { variant?: string; size?: string; loading?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      className={`h-button h-${variant} h-size-${size} ${className}`}
    />
  )
}
export const Textarea = ({ className = '', ...props }: ComponentProps<'textarea'>) => (
  <textarea {...props} className={`h-field ${className}`} />
)
export const Input = ({ className = '', ...props }: ComponentProps<'input'>) => (
  <input {...props} className={`h-field ${className}`} />
)
export const Codicon = ({ name, size, className = '' }: { name: string; size?: number; className?: string }) => (
  <i aria-hidden="true" className={`codicon codicon-${name} ${className}`} style={{ fontSize: size }} />
)
export function Switch({
  checked,
  onCheckedChange,
  ...props
}: {
  checked: boolean
  onCheckedChange: (on: boolean) => void
  'aria-label'?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={props['aria-label']}
      aria-checked={checked}
      className="h-switch"
      onClick={() => onCheckedChange(!checked)}
    >
      <span />
    </button>
  )
}
export const EmptyState = ({ title, description }: { title?: ReactNode; description?: ReactNode }) => (
  <div className="h-empty">
    <strong>{title}</strong>
    <p>{description}</p>
  </div>
)
export function ConfirmDialog(p: {
  open: boolean
  onClose: () => void
  onConfirm: () => Promise<void> | void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  confirmLabel?: string
}) {
  if (!p.open) return null
  return (
    <div className="h-backdrop">
      <div role="dialog" className="h-dialog">
        <h2>{p.title}</h2>
        <p>{p.description}</p>
        {p.children}
        <footer>
          <Button variant="ghost" onClick={p.onClose}>
            Cancel
          </Button>
          <Button
            onClick={async () => {
              await p.onConfirm()
              p.onClose()
            }}
          >
            {p.confirmLabel}
          </Button>
        </footer>
      </div>
    </div>
  )
}
