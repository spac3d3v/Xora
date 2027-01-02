import { useEffect, useRef, useState } from 'react'
import { Columns2, HardDrive, House, Images, Keyboard, Plus, Search, Settings as Gear, Star, X } from 'lucide-react'
import { FolderIcon } from './components/icons'
import { bytes } from './lib/format'
import type { ReactNode } from 'react'
import { api } from './lib/api'
import { filesChanged, useStored } from './lib/fileStore'
import { useLoad } from './lib/hooks'
import { FilePane, useDrop } from './components/FilePane'
import { Button, State } from './components/ui'
import { Settings, type Page } from './components/Settings'
import { Palette, type Command } from './components/Palette'

interface Tab { id: number; path: string }
const HOME = 'home'
const label = (path: string) => (path === HOME ? 'Home' : path.split('\\').filter(Boolean).at(-1) ?? path)

export default function Files({ waiting, updates }: { waiting: ReactNode; updates: ReactNode }) {
  const places = useLoad(api.duplicateFolders)
  const disks = useLoad(api.disks)
  const drop = useDrop()
  const [tabs, setTabs] = useStored<Tab[]>('xora.tabs', [{ id: 1, path: HOME }])
  const [active, setActive] = useStored('xora.tab', 1)
  const [second, setSecond] = useStored<string | null>('xora.split', null)
  const [favourites, setFavourites] = useStored<string[]>('xora.favourites', [])
  const [side, setSide] = useState(0)
  const [settings, setSettings] = useState<Page>()
  const [palette, setPalette] = useState(false)
  const [hidden, setHidden] = useStored('ctrl.hidden', false)
  const [details, setDetails] = useStored('xora.details', true)
  const [, setView] = useStored('xora.view', 'tiles')
  const closed = useRef<string[]>([])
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
    const gone = tabs[at]
    if (gone) closed.current = [...closed.current.slice(-9), gone.path]
    setTabs(left)
    if (id === tab.id) setActive(left[Math.min(at, left.length - 1)].id)
  }
  const show = (path: string) => {
    if (side === 1 && second !== null) setSecond(path)
    else setTabs(tabs.map(t => (t.id === tab.id ? { ...t, path } : t)))
  }
  const favourite = (path: string) => { if (!favourites.includes(path)) setFavourites([...favourites, path].slice(-20)) }

  const reopen = () => {
    if (tabs.length >= 12) return
    const path = closed.current.pop()
    if (path) newTab(path)
  }
  const goTab = (at: number) => { const t = tabs[at]; if (t) { setActive(t.id); setSide(0) } }
  const turnTab = (by: 1 | -1) => goTab((tabs.findIndex(t => t.id === tab.id) + by + tabs.length) % tabs.length)
  const split = () => { setSecond(second === null ? tab.path : null); setSide(0) }
  const switchPane = () => {
    if (second === null) return
    const next = side === 0 ? 1 : 0
    setSide(next)
    document.querySelectorAll<HTMLElement>('[data-pane]')[next]?.querySelector<HTMLElement>('[aria-multiselectable]')?.focus()
  }

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      // The web view's own find, reload and print would only get in the way.
      if ((ctrl && ['f', 'g', 'p', 'r'].includes(key)) || ['f3', 'f5', 'f7'].includes(key)) e.preventDefault()
      if (document.querySelector('dialog[open]')) return
      // AltGr arrives as Ctrl+Alt and types characters on many keyboards.
      if (ctrl && e.altKey) return
      const digit = /^Digit([1-9])$/.exec(e.code)?.[1]
      if (key === 'f1') setSettings('Shortcuts')
      else if (key === 'f6') switchPane()
      else if (e.altKey && key === 'p') setDetails(!details)
      else if (!ctrl) return
      else if (key === 't') (e.shiftKey ? reopen() : newTab())
      else if (key === 'w') closeTab(tab.id)
      else if (key === 'tab') turnTab(e.shiftKey ? -1 : 1)
      else if (digit && e.shiftKey && Number(digit) <= 3) setView(['xl', 'tiles', 'details'][Number(digit) - 1])
      else if (digit && !e.shiftKey) goTab(Number(digit) - 1)
      else if (key === 'h') setHidden(!hidden)
      else if (key === '\\') split()
      else if (key === 'k') setPalette(true)
      else if (key === ',') setSettings('General')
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
  const heading = (text: string) => <h2 className="mt-4 px-2.5 pb-1 text-xs font-semibold text-muted">{text}</h2>
  const usage = (d: { total: number; free: number }) => {
    const used = d.total ? (d.total - d.free) / d.total : 0
    return <span className="block h-1.5 overflow-hidden rounded-full bg-line"><span className={`block h-full rounded-full ${used > 0.9 ? 'bg-danger' : 'bg-accent'}`} style={{ width: `${used * 100}%` }} /></span>
  }

  const drive = (d: { label: string; mount: string }) => `${d.label || 'Local disk'} (${d.mount.replace(/\\$/, '')})`
  const commands: Command[] = [
    { label: 'Home', hint: 'Folder', act: () => show(HOME) },
    ...pinned.map(p => ({ label: p.name, hint: p.path, act: () => show(p.path) })),
    ...favourites.map(path => ({ label: label(path), hint: path, act: () => show(path) })),
    ...drives.map(d => ({ label: drive(d), hint: 'Drive', act: () => show(d.mount) })),
    { label: 'New tab', hint: 'Ctrl+T', act: () => newTab() },
    { label: second === null ? 'Split view' : 'Single view', hint: 'Ctrl+\\', act: split },
    { label: 'Refresh', hint: 'F5', act: filesChanged },
    { label: 'Extra large icons', hint: 'Ctrl+Shift+1', act: () => setView('xl') },
    { label: 'Large icons', hint: 'Ctrl+Shift+2', act: () => setView('tiles') },
    { label: 'Details list', hint: 'Ctrl+Shift+3', act: () => setView('details') },
    { label: hidden ? 'Hide hidden files' : 'Show hidden files', hint: 'Ctrl+H', act: () => setHidden(!hidden) },
    { label: details ? 'Hide details panel' : 'Show details panel', hint: 'Alt+P', act: () => setDetails(!details) },
    { label: 'Settings', hint: 'Ctrl+,', act: () => setSettings('General') },
    { label: 'Keyboard shortcuts', hint: 'F1', act: () => setSettings('Shortcuts') },
  ]

  const home = (
    <section className="card min-h-0 min-w-0 flex-1 overflow-y-auto rounded-2xl border border-line p-6">
      <State loading={places.loading} error={places.error}>
        <h2 className="text-xl font-semibold">Your folders</h2>
        <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
          {[...pinned, ...favourites.map(path => ({ path, name: label(path) }))].map(p => (
            <button key={p.path} type="button" {...drop(p.path)} onClick={() => show(p.path)}
              className="flex items-center gap-3 rounded-2xl border border-line bg-bg/50 p-3 text-left transition hover:border-accent">
              <FolderIcon name={p.name} size={52} /><span className="truncate font-semibold">{p.name}</span>
            </button>
          ))}
        </div>
        <h2 className="mt-8 text-xl font-semibold">Drives</h2>
        <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
          {drives.map(d => (
            <button key={d.mount} type="button" {...drop(d.mount)} onClick={() => show(d.mount)}
              className="flex items-center gap-4 rounded-2xl border border-line bg-bg/50 p-4 text-left transition hover:border-accent">
              <HardDrive size={36} strokeWidth={1.3} className="shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 flex-1 space-y-1.5">
                <span className="block truncate font-semibold">{drive(d)}</span>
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
    ? <div key={key} data-pane className="flex min-w-0 flex-1" onPointerDown={() => setSide(which)}>{home}</div>
    : <div key={key} data-pane className="flex min-w-0 flex-1"><FilePane path={path} active={second !== null && side === which} onActivate={() => setSide(which)}
        current={side === which || second === null} onPath={onPath} onNewTab={newTab} onFavourite={favourite} /></div>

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
        <button type="button" onClick={() => setPalette(true)}
          className="flex w-56 shrink items-center gap-2 rounded-lg border border-line bg-bg/60 px-3 py-1.5 text-muted hover:text-text">
          <Search size={14} aria-hidden /><span className="flex-1 truncate text-left">Go to…</span><kbd className="font-sans text-xs">Ctrl+K</kbd>
        </button>
        <Button variant="ghost" aria-pressed={second !== null} title="Split view (Ctrl+\\)" onClick={split}>
          <Columns2 size={15} aria-hidden />{second === null ? 'Split view' : 'Single view'}
        </Button>
        {waiting}
        <Button variant="ghost" aria-label="Settings" title="Settings (Ctrl+,)" onClick={() => setSettings('General')}><Gear size={17} /></Button>
      </div>
      <div className="flex min-h-0 flex-1 gap-2 border-t border-line p-2">
        <div className="flex w-52 shrink-0 flex-col">
          <nav aria-label="Places" className="min-h-0 flex-1 overflow-y-auto">
            {row(HOME, 'Home', <House size={18} className="text-accent" aria-hidden />)}
            {pictures && row(pictures.path, 'Gallery', <Images size={18} className="text-accent" aria-hidden />)}
            {heading('Folders')}
            {pinned.map(p => row(p.path, p.name, <FolderIcon name={p.name} size={20} />))}
            {favourites.length > 0 && heading('Favourites')}
            {favourites.map(f => row(f, label(f), <Star size={18} className="shrink-0 text-warn" aria-hidden />, () => setFavourites(favourites.filter(x => x !== f))))}
            {heading('This PC')}
            {drives.map(d => (
              <div key={d.mount} title={`${bytes(d.free)} free of ${bytes(d.total)}`}>
                {row(d.mount, drive(d), <HardDrive size={18} className="shrink-0 text-muted" aria-hidden />)}
                <div className="mx-2.5 mb-1 pl-7">{usage(d)}</div>
              </div>
            ))}
          </nav>
          <div className="flex gap-1 border-t border-line pt-2">
            <Button variant="ghost" className="flex-1 !justify-start" onClick={() => setSettings('General')}><Gear size={16} aria-hidden />Settings</Button>
            <Button variant="ghost" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (F1)" onClick={() => setSettings('Shortcuts')}><Keyboard size={16} /></Button>
          </div>
        </div>
        {pane(tab.id, tab.path, 0, path => setTabs(all => all.map(t => (t.id === tab.id ? { ...t, path } : t))))}
        {second !== null && pane('second', second, 1, setSecond)}
      </div>
      {settings && <Settings page={settings} onPage={setSettings} onClose={() => setSettings(undefined)} updates={updates} />}
      {palette && <Palette commands={commands} onClose={() => setPalette(false)} />}
    </div>
  )
}
