import { useEffect, useRef, useState } from 'react'
import { search } from '../lib/format'

export interface Command { label: string; hint?: string; act: () => void }

/** Ctrl+K: jump to a folder or run a command by typing part of its name. */
export function Palette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)
  const found = search(commands, query, c => `${c.label} ${c.hint ?? ''}`)
  useEffect(() => { dialog.current?.showModal() }, [])
  useEffect(() => { document.getElementById(`command-${at}`)?.scrollIntoView({ block: 'nearest' }) }, [at])
  const choose = (c?: Command) => {
    if (!c) return
    dialog.current?.close(); onClose(); c.act()
  }

  return (
    <dialog ref={dialog} aria-label="Command search" onCancel={e => { e.preventDefault(); onClose() }}
      onClick={e => { if (e.target === dialog.current) onClose() }}
      className="palette mx-auto mt-[12vh] w-[min(34rem,92vw)] rounded-2xl border border-line bg-card p-0 text-text shadow-2xl">
      <input autoFocus className="w-full border-b border-line bg-transparent px-4 py-3 text-base placeholder:text-muted"
        placeholder="Go to a folder or find a command" role="combobox" aria-expanded aria-controls="commands"
        aria-activedescendant={found[at] ? `command-${at}` : undefined}
        value={query} onChange={e => { setQuery(e.target.value); setAt(0) }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') setAt(Math.min(found.length - 1, at + 1))
          else if (e.key === 'ArrowUp') setAt(Math.max(0, at - 1))
          else if (e.key === 'Enter') choose(found[at])
          else return
          e.preventDefault()
        }} />
      <ul id="commands" role="listbox" className="max-h-80 overflow-y-auto p-1">
        {found.map((c, n) => (
          <li key={`${c.label}${c.hint ?? ''}`} id={`command-${n}`} role="option" aria-selected={n === at}
            onPointerMove={() => setAt(n)} onClick={() => choose(c)}
            className={`flex justify-between gap-3 rounded-lg px-3 py-2 ${n === at ? 'bg-strong/25' : ''}`}>
            <span className="truncate">{c.label}</span>
            <span className="min-w-0 truncate text-xs text-muted">{c.hint}</span>
          </li>
        ))}
        {!found.length && <li className="px-3 py-2 text-muted">No matching folder or command.</li>}
      </ul>
    </dialog>
  )
}
