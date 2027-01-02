import { useCallback, useEffect, useRef, useState } from 'react'

/** What Ctrl+C or Ctrl+X picked up, shared by every tab and pane. */
export const clipboard: { paths: string[]; cut: boolean } = { paths: [], cut: false }

const listeners = new Set<() => void>()
/** Tells every open pane to read its folder again. */
export const filesChanged = () => listeners.forEach(f => f())
export function useFilesVersion() {
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const bump = () => setVersion(v => v + 1)
    listeners.add(bump)
    return () => { listeners.delete(bump) }
  }, [])
  return version
}

const storedListeners = new Map<string, Set<(value: unknown) => void>>()

/** State remembered on this PC, and shared by everything that uses the same key. */
export function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T) ?? initial } catch { return initial }
  })
  const latest = useRef(value)
  latest.current = value

  useEffect(() => {
    const set = storedListeners.get(key) ?? new Set()
    storedListeners.set(key, set)
    const listen = (next: unknown) => { latest.current = next as T; setValue(next as T) }
    set.add(listen)
    return () => { set.delete(listen) }
  }, [key])

  const update = useCallback((next: T | ((old: T) => T)) => {
    const result = typeof next === 'function' ? (next as (old: T) => T)(latest.current) : next
    latest.current = result
    try { localStorage.setItem(key, JSON.stringify(result)) } catch { /* only a convenience */ }
    setValue(result)
    storedListeners.get(key)?.forEach(f => f(result))
  }, [key])
  return [value, update] as const
}
