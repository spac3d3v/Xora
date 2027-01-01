import { useEffect, useState } from 'react'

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

/** State remembered on this PC. */
export function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T) ?? initial } catch { return initial }
  })
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* only a convenience */ }
  }, [key, value])
  return [value, setValue] as const
}
