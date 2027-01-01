import { useCallback, useEffect, useRef, useState } from 'react'

/** Loads data, optionally repeating. The next poll waits for the previous one. */
export function useLoad<T>(load: () => Promise<T>, intervalMs?: number) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(true)
  const latest = useRef(load)
  latest.current = load
  const request = useRef(0)

  const reload = useCallback(async () => {
    const id = ++request.current
    try {
      const value = await latest.current()
      if (id !== request.current) return
      setData(value)
      setError(undefined)
    } catch (e) {
      if (id === request.current) setError(String(e))
    } finally {
      if (id === request.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    let timer: number | undefined
    let stopped = false
    const tick = async () => {
      // Skip work while the window is minimised.
      if (!document.hidden) await reload()
      if (!stopped && intervalMs) timer = window.setTimeout(tick, intervalMs)
    }
    void reload().then(() => { if (!stopped && intervalMs) timer = window.setTimeout(tick, intervalMs) })
    return () => { stopped = true; window.clearTimeout(timer) }
  }, [reload, intervalMs])

  return { data, error, loading, reload }
}

/** The last 40 values picked from successive readings. */
export function useHistory<T>(reading: T | undefined, pick: (reading: T) => number): number[] {
  const [values, setValues] = useState<number[]>([])
  useEffect(() => {
    if (reading !== undefined) setValues(v => [...v.slice(-39), pick(reading)])
  }, [reading])
  return values
}
