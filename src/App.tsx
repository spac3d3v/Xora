import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './lib/api'
import { StoreContext, type Store } from './lib/store'
import type { Update } from './lib/types'
import { Button } from './components/ui'
import Files from './Files'
import { useAppearance } from './lib/settings'
import { filesChanged } from './lib/fileStore'

interface Ask { title: string; body: string; action: string; resolve: (ok: boolean) => void }

export default function App() {
  const [toast, setToast] = useState<{ text: string; bad: boolean }>()
  const [ask, setAsk] = useState<Ask>()
  const [update, setUpdate] = useState<Update>()
  const [busy, setBusy] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)

  useAppearance()

  useEffect(() => {
    document.documentElement.dataset.glass = ''
    const ignore = (e: DragEvent) => e.preventDefault()
    window.addEventListener('dragover', ignore)
    window.addEventListener('drop', ignore)
    // Files may have changed in another program while Xora was in the background.
    let left = 0
    const blur = () => { left = Date.now() }
    const focus = () => { if (left && Date.now() - left > 2000) filesChanged(); left = 0 }
    window.addEventListener('blur', blur)
    window.addEventListener('focus', focus)
    return () => {
      window.removeEventListener('blur', blur)
      window.removeEventListener('focus', focus)
      window.removeEventListener('dragover', ignore)
      window.removeEventListener('drop', ignore)
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(undefined), toast.bad ? 8000 : 3000)
    return () => window.clearTimeout(t)
  }, [toast])

  useEffect(() => { if (ask) dialog.current?.showModal() }, [ask])

  const run: Store['run'] = useCallback(async (action, success) => {
    try {
      await action()
      if (success) setToast({ text: success, bad: false })
      return true
    } catch (e) {
      setToast({ text: String(e), bad: true })
      return false
    }
  }, [])
  const confirm: Store['confirm'] = useCallback(
    (title, body, action) => new Promise(resolve => setAsk({ title, body, action, resolve })), [])
  const answer = (ok: boolean) => { ask?.resolve(ok); setAsk(undefined) }

  // Only when asked: Xora does not contact the internet on its own.
  const check = () => run(async () => {
    const found = await api.checkUpdate()
    if (found) setUpdate(found)
    else setToast({ text: 'Xora is up to date.', bad: false })
  })
  const install = () => run(async () => {
    let total = 0
    setBusy('Downloading…')
    try {
      await api.installUpdate(p => {
        total = p.total ?? total
        setBusy(p.installing ? 'Installing…' : total ? `Downloading ${Math.round(p.done / total * 100)}%` : 'Downloading…')
      })
    } finally { setBusy('') }
  })

  return (
    <StoreContext.Provider value={{ run, confirm }}>
      <Files
        waiting={update && <Button variant="primary" disabled={!!busy} onClick={install}>{busy || `Install ${update.version}`}</Button>}
        updates={update
          ? <Button variant="primary" disabled={!!busy} onClick={install}>{busy || `Install ${update.version}`}</Button>
          : <Button onClick={check}>Check for updates</Button>} />
      {toast && (
        <div role="status" popover="manual" ref={el => { if (el && !el.matches(':popover-open')) el.showPopover() }}
          className={`fixed top-auto left-auto m-0 text-text right-4 bottom-4 max-w-sm rounded-lg border border-line bg-card px-4 py-3 shadow-xl ${toast.bad ? 'text-danger' : ''}`}>
          {toast.text}
        </div>
      )}
      <dialog ref={dialog} onCancel={() => answer(false)} aria-labelledby="ask-title"
        className="m-auto w-[26rem] rounded-xl border border-line bg-card p-5 text-text">
        {ask && (
          <>
            <h2 id="ask-title" className="mb-2 text-base font-semibold">{ask.title}</h2>
            <p className="mb-5 break-words whitespace-pre-line text-muted">{ask.body}</p>
            <div className="flex justify-end gap-2">
              <Button autoFocus onClick={() => { dialog.current?.close(); answer(false) }}>Cancel</Button>
              <Button variant="primary" onClick={() => { dialog.current?.close(); answer(true) }}>{ask.action}</Button>
            </div>
          </>
        )}
      </dialog>
    </StoreContext.Provider>
  )
}
