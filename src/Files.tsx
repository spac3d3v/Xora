import { useEffect, useState } from 'react'
import { Columns2, HardDrive, House, Images, Plus, Star, X } from 'lucide-react'
import { FolderIcon } from './components/icons'
import { bytes } from './lib/format'
import type { ReactNode } from 'react'
import { api } from './lib/api'
import { useStored } from './lib/fileStore'
import { useLoad } from './lib/hooks'
import { FilePane, useDrop } from './components/FilePane'
import { Button, State } from './components/ui'

interface Tab { id: number; path: string }
const HOME = 'home'
const label = (path: string) => (path === HOME ? 'Home' : path.split('\\').filter(Boolean).at(-1) ?? path)

export default function Files({ extra }: { extra: ReactNode }) {
  const places = useLoad(api.duplicateFolders)
  const disks = useLoad(api.disks)
  const drop = useDrop()
  const [tabs, setTabs] = useStored<Tab[]>('xora.tabs', [{ id: 1, path: HOME }])
  const [active, setActive] = useStored('xora.tab', 1)
  const [second, setSecond] = useStored<string | null>('xora.split', null)
  const [favourites, setFavourites] = useStored<string[]>('xora.favourites', [])
  const [side, setSide] = useState(0)
  const tab = tabs.find(t => t.id === active) ?? tabs[0] ?? { id: 1, path: HOME }

  const newTab = (path = HOME) => {
    if (!path || tabs.length >= 12) return
    const id = Math.max(0, ...tabs.map(t => t.id)) + 1
    setTabs([...tabs, { id, path }]); setActive(id); setSide(0)
  }
  const closeTab = (id: number) => {
    if (tabs.length < 2) return
    const at = tabs.findIndex(t => t.id === id)
    const left = tabs.filter(t => t.id !== id)
    setTabs(left)
    if (id === tab.id) setActive(left[Math.min(at, left.length - 1)].id)
  }
  const show = (path: string) => {
    if (side === 1 && second !== null) setSecond(path)
    else setTabs(tabs.map(t => (t.id === tab.id ? { ...t, path } : t)))
  }
  const favourite = (path: string) => { if (!favourites.includes(path)) setFavourites([...favourites, path].slice(-20)) }

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (!e.ctrlKey || document.querySelector('dialog[open]')) return
      if (e.key.toLowerCase() === 't') newTab()
      else if (e.key.toLowerCase() === 'w') closeTab(tab.id)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })

  const pinned = places.data ?? []
  const drives = disks.data ?? []
  const pictures = pinned.find(p => p.name === 'Pictures')

  const row = (path: string, name: string, icon: ReactNode, remove?: () => void) => (
    <div key={path} {...(path === HOME ? {} : drop(path))} className="group flex items-center">
      <button type="button" title={path === HOME ? 'Home' : path} onClick={() => show(path)}
        className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition ${tab.path === path ? 'bg-hover font-semibold' : 'hover:bg-hover'}`}>
        {icon}<span className="truncate">{name}</span>
      </button>
      {remove && <button type="button" aria-label={`Unpin ${name}`} className="px-1 text-muted opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={remove}><X size={13} /></button>}
    </div>
  )
  const heading = (text: string) => <p className="mt-3 px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-muted uppercase">{text}</p>
  const usage = (d: { total: number; free: number }) => {
    const used = d.total ? (d.total - d.free) / d.total : 0
    return <span className="block h-1.5 overflow-hidden rounded-full bg-line"><span className={`block h-full rounded-full ${used > 0.9 ? 'bg-danger' : 'bg-accent'}`} style={{ width: `${used * 100}%` }} /></span>
  }

  const home = (
    <section className="card min-h-0 min-w-0 flex-1 overflow-y-auto rounded-2xl border border-line p-6">
      <State loading={places.loading} error={places.error}>
        <h2 className="text-xl font-semibold">Your folders</h2>
        <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
          {[...pinned, ...favourites.map(path => ({ path, name: label(path) }))].map(p => (
            <button key={p.path} type="button" {...drop(p.path)} onClick={() => show(p.path)}
              className="flex items-center gap-3 rounded-2xl border border-line bg-bg/50 p-3 text-left transition hover:-translate-y-0.5 hover:border-accent">
              <FolderIcon name={p.name} size={52} /><span className="truncate font-semibold">{p.name}</span>
            </button>
          ))}
        </div>
        <h2 className="mt-8 text-xl font-semibold">Drives</h2>
        <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
          {drives.map(d => (
            <button key={d.mount} type="button" {...drop(d.mount)} onClick={() => show(d.mount)}
              className="flex items-center gap-4 rounded-2xl border border-line bg-bg/50 p-4 text-left transition hover:-translate-y-0.5 hover:border-accent">
              <HardDrive size={36} strokeWidth={1.3} className="shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 flex-1 space-y-1.5">
                <span className="block truncate font-semibold">{d.label || 'Local disk'} ({d.mount.replace(/\\$/, '')})</span>
                {usage(d)}
                <span className="block text-xs text-muted">{bytes(d.free)} free of {bytes(d.total)}</span>
              </span>
            </button>
          ))}
        </div>
      </State>
    </section>
  )

  const pane = (key: string | number, path: string, which: number, onPath: (p: string) => void) => path === HOME
    ? <div key={key} className="flex min-w-0 flex-1" onPointerDown={() => setSide(which)}>{home}</div>
    : <FilePane key={key} path={path} active={second !== null && side === which} onActivate={() => setSide(which)}
        onPath={onPath} onNewTab={newTab} onFavourite={favourite} />

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 px-3 pt-2">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none]">
          {tabs.map(t => (
            <span key={t.id} {...(t.path === HOME ? {} : drop(t.path))}
              className={`flex w-48 min-w-24 shrink items-center gap-2 rounded-t-xl border border-b-0 pr-2 pl-3 ${t.id === tab.id ? 'border-line bg-card' : 'border-transparent text-muted hover:bg-hover'}`}>
              {t.path === HOME ? <House size={16} className="shrink-0 text-accent" aria-hidden /> : <FolderIcon name={label(t.path)} size={18} />}
              <button type="button" aria-pressed={t.id === tab.id} title={label(t.path)} className="min-w-0 flex-1 truncate py-2 text-left" onClick={() => { setActive(t.id); setSide(0) }}>{label(t.path)}</button>
              {tabs.length > 1 && <button type="button" aria-label={`Close ${label(t.path)}`} className="rounded p-0.5 hover:bg-hover" onClick={() => closeTab(t.id)}><X size={13} /></button>}
            </span>
          ))}
          <Button variant="ghost" aria-label="New tab" title="New tab (Ctrl+T)" onClick={() => newTab()}><Plus size={16} /></Button>
        </div>
        <Button variant="ghost" aria-pressed={second !== null} onClick={() => { setSecond(second === null ? tab.path : null); setSide(0) }}>
          <Columns2 size={15} aria-hidden />{second === null ? 'Split view' : 'Single view'}
        </Button>
        {extra}
      </div>
      <div className="flex min-h-0 flex-1 gap-2 border-t border-line p-2">
        <nav aria-label="Places" className="flex w-48 shrink-0 flex-col overflow-y-auto">
          {row(HOME, 'Home', <House size={18} className="text-accent" aria-hidden />)}
          {pictures && row(pictures.path, 'Gallery', <Images size={18} className="text-accent" aria-hidden />)}
          {heading('Folders')}
          {pinned.map(p => row(p.path, p.name, <FolderIcon name={p.name} size={20} />))}
          {favourites.length > 0 && heading('Pinned')}
          {favourites.map(f => row(f, label(f), <Star size={18} className="shrink-0 text-warn" aria-hidden />, () => setFavourites(favourites.filter(x => x !== f))))}
          {heading('This PC')}
          {drives.map(d => row(d.mount, `${d.label || 'Local disk'} (${d.mount.replace(/\\$/, '')})`, <HardDrive size={18} className="shrink-0 text-muted" aria-hidden />))}
        </nav>
        {pane(tab.id, tab.path, 0, path => setTabs(all => all.map(t => (t.id === tab.id ? { ...t, path } : t))))}
        {second !== null && pane('second', second, 1, setSecond)}
      </div>
    </div>
  )
}
