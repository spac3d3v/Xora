import { useEffect, useRef, useState, type ReactNode } from 'react'

const cache = new Map<string, string>()
/** A picture already loaded, to show while a sharper one is read. */
export const cached = (id: string) => cache.get(id)
const waiting: (() => void)[] = []
let running = 0

/** At most four pictures are read at once, so scrolling stays smooth. */
async function limited<T>(job: () => Promise<T>): Promise<T> {
  if (running >= 4) await new Promise<void>(go => waiting.push(go))
  else running++
  try { return await job() } finally {
    const next = waiting.shift()
    if (next) next()
    else running--
  }
}

/** Loads a picture only once it scrolls into view. Shows the fallback if Windows has none. */
export function Thumb({ id, load, fallback, className }: { id: string; load: () => Promise<string>; fallback: ReactNode; className: string }) {
  const [url, setUrl] = useState(cache.get(id))
  const box = useRef<HTMLSpanElement>(null)
  const latest = useRef(load)
  latest.current = load

  useEffect(() => {
    setUrl(cache.get(id))
    if (cache.has(id) || !box.current) return
    let live = true
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      seen.disconnect()
      // Skip work for rows that were replaced while queued.
      limited(async () => (live ? latest.current() : undefined)).then(value => {
        if (!value) return
        if (cache.size > 800) cache.clear()
        cache.set(id, value)
        if (live) setUrl(value)
      }, () => {})
    })
    seen.observe(box.current)
    return () => { live = false; seen.disconnect() }
  }, [id])

  return (
    <span ref={box} aria-hidden className={`grid shrink-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center overflow-hidden ${className}`}>
      {url ? <img src={url} alt="" className="max-h-full min-h-0 max-w-full min-w-0 object-contain" /> : fallback}
    </span>
  )
}
