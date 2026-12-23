/**
 * The part of `@hermes/plugin-sdk` this plugin uses.
 *
 * Hermes injects the SDK at runtime and publishes no package, so these shapes are
 * transcribed from its source (apps/desktop/src/sdk/index.ts and contrib/plugin.ts).
 * An import the running app doesn't export stops the whole plugin from loading: keep
 * this list short.
 */
declare module '@hermes/plugin-sdk' {
  import type { ComponentProps, ReactNode } from 'react'

  export interface ReadableAtom<T> {
    get(): T
    listen(cb: (value: T) => void): () => void
    subscribe(cb: (value: T) => void): () => void
  }
  export interface WritableAtom<T> extends ReadableAtom<T> {
    set(value: T): void
  }
  export function atom<T>(value: T): WritableAtom<T>
  export function useValue<T>(atom: ReadableAtom<T>): T

  export interface PluginStorage {
    get<T>(key: string, fallback: T): T
    set(key: string, value: unknown): void
    remove(key: string): void
  }

  export interface PluginContext {
    register(c: { id: string; area: string; title?: string; render?: () => ReactNode; data?: unknown }): () => void
    rest<T>(path: string, opts?: { method?: string; body?: unknown; timeoutMs?: number }): Promise<T>
    storage: PluginStorage
    os: { writeClipboard(text: string): Promise<boolean> }
  }

  export interface HermesPlugin {
    id: string
    name?: string
    description?: string
    register(ctx: PluginContext): void
  }

  export const host: {
    notify(input: { kind?: 'error' | 'warning' | 'info' | 'success'; title?: string; message: string }): void
    notifyError(error: unknown, title: string): void
    revealPane?(paneId: string): void
    /** True while the pane is on screen. Absent on older desktops. */
    paneVisibility?(paneId: string): ReadableAtom<boolean>
  }

  export const PALETTE_AREA: string

  export const queryClient: { invalidateQueries(filter: { queryKey: readonly unknown[] }): Promise<void> }
  export function useQuery<T>(options: {
    queryKey: readonly unknown[]
    queryFn: () => Promise<T>
    refetchInterval?: number | false
    enabled?: boolean
    retry?: boolean
    staleTime?: number
  }): { data: T | undefined; error: unknown; isLoading: boolean }

  export function Button(
    props: ComponentProps<'button'> & {
      variant?: 'default' | 'secondary' | 'ghost' | 'outline'
      size?: 'default' | 'xs' | 'sm' | 'icon-xs'
      loading?: boolean
    },
  ): ReactNode
  export function Textarea(props: Omit<ComponentProps<'textarea'>, 'size'>): ReactNode
  export function Input(props: Omit<ComponentProps<'input'>, 'size' | 'prefix' | 'suffix'>): ReactNode
  export function Switch(props: {
    id?: string
    size?: 'default' | 'xs'
    checked: boolean
    onCheckedChange: (checked: boolean) => void
    'aria-label'?: string
  }): ReactNode
  export function Codicon(props: { name: string; size?: number | string; className?: string }): ReactNode
  export function EmptyState(props: { title?: ReactNode; description?: ReactNode; action?: ReactNode }): ReactNode
  export function ConfirmDialog(props: {
    open: boolean
    onClose: () => void
    onConfirm: () => Promise<void> | void
    title: ReactNode
    description?: ReactNode
    children?: ReactNode
    confirmLabel?: string
    dismissOnConfirm?: boolean
  }): ReactNode
}

declare module '*.css' {
  const text: string
  export default text
}
