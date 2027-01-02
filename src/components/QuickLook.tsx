import { useEffect, useRef, useState } from 'react'
import { File, Folder } from 'lucide-react'
import { convertFileSrc } from '@tauri-apps/api/core'
import { api } from '../lib/api'
import { iconKey, mediaKind } from '../lib/files'
import { bytes } from '../lib/format'
import type { FileItem } from '../lib/types'
import { cached, Thumb } from './Thumb'
import { Button } from './ui'

/** Space preview. Arrows move through the list; Space or Escape closes. */
export function QuickLook({ item, onMove, onOpen, onClose }: {
  item: FileItem; onMove: (step: number) => void; onOpen: () => void; onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState<{ path: string; body: string }>()

  useEffect(() => { dialog.current?.showModal(); dialog.current?.focus() }, [])
  const kind = item.isDir ? null : mediaKind(item.name)
  const [media, setMedia] = useState<{ path: string; url: string }>()
  useEffect(() => {
    if (!kind) return
    let live = true
    api.allowMedia(item.path).then(() => { if (live) setMedia({ path: item.path, url: convertFileSrc(item.path) }) }, () => {})
    return () => { live = false }
  }, [item.path, kind])

  useEffect(() => {
    if (item.isDir || kind) return
    let live = true
    // A short delay avoids reading files that are only being arrowed past.
    const timer = window.setTimeout(() => {
      api.previewText(item.path).then(body => { if (live && body) setText({ path: item.path, body }) }, () => {})
    }, 80)
    return () => { live = false; window.clearTimeout(timer) }
  }, [item.path, item.isDir, kind])

  const body = text?.path === item.path ? text.body : undefined
  const Icon = item.isDir ? Folder : File
  // The grid's smaller picture is usually loaded already.
  const small = item.isDir ? undefined : cached(`128:${iconKey(item)}`) ?? cached(`320:${iconKey(item)}`)
  return (
    <dialog ref={dialog} tabIndex={-1} onCancel={e => { e.preventDefault(); onClose() }}
      onClick={e => { if (e.target === dialog.current) onClose() }}
      onKeyDown={e => {
        const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
        if (e.key === ' ') { if (!e.repeat) onClose() }
        else if (e.key === 'Enter') onOpen()
        else if (step) onMove(step)
        else return
        e.preventDefault()
      }}
      aria-label={`Preview of ${item.name}`}
      className="quicklook m-auto w-[min(52rem,90vw)] rounded-2xl border border-line bg-card p-0 text-text shadow-2xl">
      <header className="flex items-center gap-3 border-b border-line px-4 py-2">
        <p className="min-w-0 flex-1 truncate font-semibold">{item.name}</p>
        <Button onClick={onOpen}>Open</Button>
        <Button variant="ghost" onClick={onClose} aria-label="Close preview">✕</Button>
      </header>
      <div key={item.path} className="page h-[60vh]">
        {media?.path === item.path && kind === 'video' ? <video src={media.url} controls autoPlay className="h-full w-full bg-black" />
          : media?.path === item.path && kind === 'audio' ? <div className="grid h-full place-items-center"><audio src={media.url} controls autoPlay /></div>
          : body
          ? <pre className="h-full overflow-auto p-4 text-xs whitespace-pre-wrap select-text">{body}</pre>
          : <Thumb id={`p:${item.modified}:${item.path}`} load={() => api.thumbnail(item.path, item.modified, 1280)}
              fallback={small ? <img src={small} alt="" className="h-full w-full object-contain" /> : <Icon size={96} className="text-muted" />} className="h-full w-full p-4" />}
      </div>
      <footer className="border-t border-line px-4 py-2 text-xs text-muted">
        {item.isDir ? 'Folder' : bytes(item.size)} · {new Date(item.modified * 1000).toLocaleString()}
      </footer>
    </dialog>
  )
}
