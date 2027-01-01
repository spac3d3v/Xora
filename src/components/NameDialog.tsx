import { useEffect, useRef, useState } from 'react'
import { Button, inputClass } from './ui'

export function NameDialog({ title, initial, onDone }: { title: string; initial: string; onDone: (name?: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(initial)
  useEffect(() => {
    dialog.current?.showModal()
    input.current?.focus()
    // Select the name but not the extension, as Explorer does.
    const dot = initial.lastIndexOf('.')
    input.current?.setSelectionRange(0, dot > 0 ? dot : initial.length)
  }, [initial])
  return (
    <dialog ref={dialog} aria-label={title} onCancel={e => { e.preventDefault(); onDone() }}
      className="m-auto w-96 rounded-xl border border-line bg-card p-5 text-text">
      <form onSubmit={e => { e.preventDefault(); if (name.trim()) onDone(name.trim()) }}>
        <h2 className="mb-3 text-base font-semibold">{title}</h2>
        <input ref={input} className={`${inputClass} mb-4 w-full select-text`} aria-label="Name" value={name} onChange={e => setName(e.target.value)} />
        <div className="flex justify-end gap-2">
          <Button onClick={() => onDone()}>Cancel</Button>
          <Button type="submit" variant="primary">OK</Button>
        </div>
      </form>
    </dialog>
  )
}
