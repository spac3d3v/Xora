import { useEffect, useLayoutEffect, useRef, useState } from 'react'

export interface MenuItem { label: string; act: () => void; hint?: string; danger?: boolean }

export function ContextMenu({ x, y, items, onClose }: { x: number; y: number; items: (MenuItem | null)[]; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState({ left: x, top: y })

  useLayoutEffect(() => {
    const r = box.current!.getBoundingClientRect()
    setAt({ left: Math.max(4, Math.min(x, window.innerWidth - r.width - 4)), top: Math.max(4, Math.min(y, window.innerHeight - r.height - 4)) })
    box.current!.querySelector('button')?.focus()
  }, [x, y])
  useEffect(() => {
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) onClose() }
    window.addEventListener('pointerdown', away, true)
    window.addEventListener('wheel', away, true)
    window.addEventListener('blur', onClose)
    return () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('wheel', away, true); window.removeEventListener('blur', onClose) }
  }, [onClose])

  return (
    <div ref={box} role="menu" style={at} className="fixed z-50 max-h-[90vh] w-56 overflow-y-auto rounded-xl border border-line bg-card p-1 shadow-2xl"
      onKeyDown={e => {
        const buttons = [...box.current!.querySelectorAll('button')]
        const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
        if (e.key === 'Escape') onClose()
        else if (e.key === 'ArrowDown') buttons[(i + 1) % buttons.length]?.focus()
        else if (e.key === 'ArrowUp') buttons[(i - 1 + buttons.length) % buttons.length]?.focus()
        else return
        e.preventDefault()
      }}>
      {items.map((item, n) => item ? (
        <button key={item.label} type="button" role="menuitem" onClick={() => { onClose(); item.act() }}
          className={`flex w-full justify-between gap-3 rounded-lg px-3 py-1.5 text-left hover:bg-hover focus:bg-hover ${item.danger ? 'text-danger' : ''}`}>
          <span>{item.label}</span>{item.hint && <span className="text-xs text-muted">{item.hint}</span>}
        </button>
      ) : <hr key={n} className="my-1 border-line" />)}
    </div>
  )
}
