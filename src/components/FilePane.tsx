import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { ArrowDownUp, ArrowLeft, ArrowRight, ArrowUp, ChevronRight, ClipboardPaste, Copy, Eye, LayoutGrid, List, Monitor, PanelRight, Pencil, Plus, RefreshCw, Scissors, Search, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import { bytes } from '../lib/format'
import { crumbs, dateGroup, isZip, kindOf, layoutRows, rowsOnScreen, runsCode, select, sortFiles, type FileSort } from '../lib/files'
import { ItemIcon } from './icons'
import { clipboard, filesChanged, useFilesVersion, useStored } from '../lib/fileStore'
import { useStore } from '../lib/store'
import type { FileItem, Listing } from '../lib/types'
import { ContextMenu, type MenuItem } from './ContextMenu'
import { NameDialog } from './NameDialog'
import { QuickLook } from './QuickLook'
import { Button, State } from './ui'

/** Folders already visited open instantly, then refresh behind the scenes. */
const seen = new Map<string, Listing>()
const DRAG = 'application/x-xora-files'
const VIEWS = { xl: { cell: 190, row: 200, icon: 132 }, tiles: { cell: 128, row: 136, icon: 72 }, details: { cell: 0, row: 36, icon: 22 } }
type View = keyof typeof VIEWS
const VIEW_NAMES: Record<View, string> = { xl: 'Extra large icons', tiles: 'Large icons', details: 'Details' }
const SORT_NAMES: Record<FileSort, string> = { name: 'Name', modified: 'Date modified', type: 'Type', size: 'Size' }
const when = (seconds: number) => new Date(seconds * 1000).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export interface PaneProps {
  path: string
  active: boolean
  /** The pane that window-wide shortcuts act on. */
  current: boolean
  onActivate: () => void
  onPath: (path: string) => void
  onNewTab: (path: string) => void
  onFavourite: (path: string) => void
}

/** Moves or copies what was dragged. Holding Ctrl copies. */
export function useDrop() {
  const { run } = useStore()
  return (dest: string) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG)) return
      e.preventDefault(); e.stopPropagation()
      e.dataTransfer.dropEffect = e.ctrlKey ? 'copy' : 'move'
    },
    onDrop: (e: DragEvent) => {
      const data = e.dataTransfer.getData(DRAG)
      if (!data) return
      e.preventDefault(); e.stopPropagation()
      const paths = JSON.parse(data) as string[]
      if (paths.includes(dest)) return
      void run(() => api.transfer(paths, dest, !e.ctrlKey)).then(filesChanged)
    },
  })
}

export function FilePane({ path, active, current: focused, onActivate, onPath, onNewTab, onFavourite }: PaneProps) {
  const { run, confirm } = useStore()
  const drop = useDrop()
  const version = useFilesVersion()
  const [listing, setListing] = useState<Listing | undefined>(() => seen.get(path))
  const [found, setFound] = useState<Listing>()
  const [error, setError] = useState<string>()
  const [query, setQuery] = useState('')
  const [address, setAddress] = useState<string>()
  const [chosenSort, setSort] = useStored<FileSort | ''>('xora.sort', '')
  // Downloads is most useful newest first, until the user picks an order.
  const sort: FileSort = chosenSort || (/\\downloads$/i.test(path) ? 'modified' : 'name')
  const [hidden, setHidden] = useStored('ctrl.hidden', false)
  const [storedView, setView] = useStored<View>('xora.view', 'tiles')
  const view: View = VIEWS[storedView] ? storedView : 'tiles'
  const [details, setDetails] = useStored('xora.details', true)
  const [askRecycle] = useStored('xora.confirmRecycle', true)
  const searchBox = useRef<HTMLInputElement>(null)
  const [drop2, setDrop2] = useState<{ x: number; y: number; items: (MenuItem | null)[] }>()
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [anchor, setAnchor] = useState<string>()
  const [cursor, setCursor] = useState<string>()
  const [looking, setLooking] = useState(false)
  const [searching, setSearching] = useState(false)
  const [scroll, setScroll] = useState(0)
  const [size, setSize] = useState({ width: 600, height: 400 })
  const [history, setHistory] = useState<{ back: string[]; forward: string[] }>({ back: [], forward: [] })
  const [menu, setMenu] = useState<{ x: number; y: number; on?: FileItem }>()
  const [naming, setNaming] = useState<{ title: string; initial: string; done: (name: string) => Promise<unknown> }>()
  const list = useRef<HTMLDivElement>(null)
  const search = useRef(0)
  const bar = useRef<HTMLElement>(null)
  const typed = useRef({ text: '', at: 0 })

  // Narrow panes keep the deepest folder of the path in view.
  useEffect(() => { if (bar.current) bar.current.scrollLeft = bar.current.scrollWidth }, [path, address, size.width])

  const top = () => { setScroll(0); list.current?.scrollTo(0, 0) }

  // Read the folder when it changes, or after any file operation.
  useEffect(() => {
    let live = true
    setListing(seen.get(path)); setError(undefined)
    api.listDir(path).then(result => {
      if (seen.size >= 40) seen.delete(seen.keys().next().value!)
      seen.set(path, result)
      if (live) setListing(result)
    }, e => { seen.delete(path); if (live) { setListing(undefined); setError(String(e)) } })
    return () => { live = false }
  }, [path, version])
  useEffect(() => {
    search.current++
    setFound(undefined); setSearching(false); setQuery(''); setPicked(new Set()); setCursor(undefined); setAnchor(undefined); top()
    return () => { void api.cancelSearch() }
  }, [path])
  useEffect(() => {
    if (!list.current) return
    const watch = new ResizeObserver(([e]) => setSize({ width: e.contentRect.width, height: e.contentRect.height }))
    watch.observe(list.current)
    return () => watch.disconnect()
  }, [])
  // The list is inert while a dialog is open, so take focus back once it has gone.
  const busyDialog = looking || !!naming || !!menu || !!drop2
  const wasBusy = useRef(false)
  useEffect(() => {
    if (wasBusy.current && !busyDialog) list.current?.focus({ preventScroll: true })
    wasBusy.current = busyDialog
  }, [busyDialog])

  const go = (to: string) => {
    if (to === path) return
    setHistory(h => ({ back: [...h.back.slice(-49), path], forward: [] }))
    onPath(to)
  }
  const step = (from: 'back' | 'forward') => {
    const to = history[from].at(-1)
    if (!to) return
    const other = from === 'back' ? 'forward' : 'back'
    setHistory({ ...history, [from]: history[from].slice(0, -1), [other]: [...history[other], path] })
    onPath(to)
  }
  const trail = crumbs(path)
  const up = trail.length > 1 ? () => go(trail[trail.length - 2].path) : undefined

  // Typing filters this folder at once; Enter searches the folders inside it too.
  const source = found ?? listing
  const needle = query.trim().toLowerCase()
  const items = useMemo(() => sortFiles(
    (source?.items ?? []).filter(i => (hidden || !i.hidden) && (!!found || i.name.toLowerCase().includes(needle))), sort),
    [source, found, hidden, needle, sort])
  const order = useMemo(() => items.map(i => i.path), [items])
  const grid = view !== 'details' && !found
  const shape = VIEWS[found ? 'details' : view]
  const columns = grid ? Math.max(1, Math.floor(size.width / shape.cell)) : 1
  const rowHeight = found ? 48 : shape.row
  const rows = useMemo(() => {
    const now = new Date()
    return layoutRows(items.length, columns, rowHeight, sort === 'modified' && !found ? i => dateGroup(items[i].modified, now) : undefined)
  }, [items, columns, rowHeight, sort, found])
  const height = rows.length ? rows[rows.length - 1].top + rows[rows.length - 1].height : 0
  const index = cursor ? order.indexOf(cursor) : -1
  const current = index >= 0 ? items[index] : undefined
  const chosen = items.filter(i => picked.has(i.path))
  const chosenPaths = () => chosen.map(i => i.path)

  const pick = (target: string, ctrl = false, shift = false) => {
    const next = select(order, picked, anchor, target, ctrl, shift)
    setPicked(next.selected); setAnchor(next.anchor); setCursor(target)
  }
  const moveTo = (to: number, shift = false) => {
    const i = Math.max(0, Math.min(items.length - 1, to))
    if (!items[i]) return
    pick(items[i].path, false, shift)
    const box = list.current
    if (!box) return
    const y = rows.find(r => i >= r.start && i < r.end)?.top ?? 0
    if (y < box.scrollTop) box.scrollTop = y
    else if (y + rowHeight > box.scrollTop + box.clientHeight) box.scrollTop = y + rowHeight - box.clientHeight
  }
  /** The item directly above or below, allowing for group headings and short rows. */
  const vertical = (by: 1 | -1) => {
    if (index < 0) return 0
    const lines = rows.filter(r => r.end > r.start)
    const at = lines.findIndex(r => index >= r.start && index < r.end)
    const next = lines[at + by]
    return next ? Math.min(next.end - 1, next.start + index - lines[at].start) : index
  }

  const runSearch = async () => {
    if (!query.trim() || searching) return
    const id = ++search.current
    setSearching(true); setPicked(new Set()); top()
    await run(async () => {
      const result = await api.searchFiles(path, query)
      if (id === search.current) setFound(result)
    })
    if (id === search.current) setSearching(false)
  }

  const change = async (action: () => Promise<unknown>, success?: string) => { await run(action, success); filesChanged() }
  const open = async (item: FileItem) => {
    if (item.isDir) return go(item.path)
    const risky = runsCode(item.name)
    if (risky && !(await confirm('Run this file?', `${item.path}\n\nOpening it can run code on this PC. Only continue if you trust it.`, 'Open'))) return
    await run(() => api.openFile(item.path, risky))
  }
  const recycle = async () => {
    if (!chosen.length) return
    const what = chosen.length === 1 ? chosen[0].path : `${chosen.length} items`
    if (!askRecycle || await confirm('Move to the Recycle Bin?', what, 'Move to Recycle Bin')) await change(() => api.recycle(chosenPaths()))
  }
  const copy = (cut: boolean) => {
    if (!chosen.length) return
    clipboard.paths = chosenPaths(); clipboard.cut = cut
    void run(async () => {}, `${chosen.length} ${chosen.length === 1 ? 'item' : 'items'} ${cut ? 'cut' : 'copied'}. Paste with Ctrl+V.`)
  }
  const paste = async () => {
    if (!clipboard.paths.length) return
    const { paths, cut } = clipboard
    await change(async () => { await api.transfer(paths, path, cut); if (cut) clipboard.paths = [] })
  }
  const rename = () => current && setNaming({ title: 'Rename', initial: current.name, done: name => change(() => api.rename(current.path, name)) })
  const create = (folder: boolean) => setNaming({
    title: folder ? 'New folder' : 'New file', initial: folder ? 'New folder' : 'New text file.txt',
    done: name => change(() => api.newItem(path, name, folder)),
  })
  const compress = () => change(() => api.compress(chosenPaths(), path), 'Zip created')

  const copyPaths = () => run(() => navigator.clipboard.writeText((chosen.length ? chosenPaths() : [path]).join('\r\n')), 'Path copied')

  // These work wherever the focus is, not only in the file list.
  useEffect(() => {
    if (!focused) return
    const anywhere = (e: globalThis.KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      const key = e.key.toLowerCase()
      const ctrl = e.ctrlKey || e.metaKey
      if (key === 'f3' || (ctrl && key === 'f')) searchBox.current?.select()
      else if (key === 'f4' || (ctrl && key === 'l') || (e.altKey && key === 'd')) setAddress(path)
      else if (key === 'f5') filesChanged()
      else if (e.altKey && key === 'arrowleft') step('back')
      else if (e.altKey && key === 'arrowright') step('forward')
      else if (e.altKey && key === 'arrowup') up?.()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', anywhere)
    return () => window.removeEventListener('keydown', anywhere)
  })
  useEffect(() => {
    if (focused && document.activeElement === document.body) list.current?.focus({ preventScroll: true })
  }, [focused, path])

  const keys = (e: KeyboardEvent) => {
    const ctrl = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    const page = Math.max(1, Math.floor(size.height / rowHeight)) * columns
    // Alt combinations are handled for the whole window.
    if (e.altKey) return
    if (e.key === 'ArrowDown') moveTo(vertical(1), e.shiftKey)
    else if (e.key === 'ArrowUp') moveTo(vertical(-1), e.shiftKey)
    else if (grid && e.key === 'ArrowRight') moveTo(index + 1, e.shiftKey)
    else if (grid && e.key === 'ArrowLeft') moveTo(index - 1, e.shiftKey)
    else if (e.key === 'PageDown') moveTo(index + page, e.shiftKey)
    else if (e.key === 'PageUp') moveTo(index - page, e.shiftKey)
    else if (e.key === 'Home') moveTo(0, e.shiftKey)
    else if (e.key === 'End') moveTo(items.length - 1, e.shiftKey)
    else if (ctrl && e.shiftKey && key === 'c') void copyPaths()
    else if (ctrl && key === 'd') void recycle()
    else if (ctrl && key === 'a') setPicked(new Set(order))
    else if (ctrl && key === 'c') copy(false)
    else if (ctrl && key === 'x') copy(true)
    else if (ctrl && key === 'v') void paste()
    else if (ctrl && e.shiftKey && key === 'n') create(true)
    else if (e.key === 'F2') rename()
    else if (e.key === 'Delete') void recycle()
    else if (e.key === ' ' && current) setLooking(true)
    else if (e.key === 'Enter' && current) void open(current)
    else if (e.key === 'Backspace') step('back')
    else if (e.key === 'Escape') setPicked(new Set())
    else if (e.key.length === 1 && !ctrl && !e.altKey) {
      // Type the start of a name to jump to it.
      const now = Date.now()
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + key, at: now }
      const hit = items.findIndex(i => i.name.toLowerCase().startsWith(typed.current.text))
      if (hit >= 0) moveTo(hit)
    } else return
    e.preventDefault()
  }

  const menuItems = (on?: FileItem): (MenuItem | null)[] => on ? [
    { label: 'Open', hint: 'Enter', act: () => void open(on) },
    { label: 'Preview', hint: 'Space', act: () => setLooking(true) },
    ...(on.isDir ? [{ label: 'Open in new tab', act: () => onNewTab(on.path) }, { label: 'Add to favourites', act: () => onFavourite(on.path) }] : []),
    null,
    { label: 'Cut', hint: 'Ctrl+X', act: () => copy(true) },
    { label: 'Copy', hint: 'Ctrl+C', act: () => copy(false) },
    { label: 'Duplicate', act: () => void change(() => api.transfer(chosenPaths(), path, false)) },
    { label: 'Rename', hint: 'F2', act: rename },
    null,
    { label: 'Compress to zip', act: () => void compress() },
    ...(!on.isDir && isZip(on.name) ? [{ label: 'Extract here', act: () => void change(() => api.extract(on.path), 'Extracted') }] : []),
    { label: 'Copy path', act: () => void run(() => navigator.clipboard.writeText(chosenPaths().join('\r\n')), 'Path copied') },
    ...(!on.isDir ? [{ label: 'Copy SHA-256', act: () => void run(async () => navigator.clipboard.writeText(await api.sha256(on.path)), 'SHA-256 copied') }] : []),
    { label: 'Show in File Explorer', act: () => void run(() => api.reveal(on.path)) },
    null,
    { label: 'Move to Recycle Bin', hint: 'Del', danger: true, act: () => void recycle() },
  ] : [
    { label: 'New folder', hint: 'Ctrl+Shift+N', act: () => create(true) },
    { label: 'New text file', act: () => create(false) },
    ...(clipboard.paths.length ? [{ label: 'Paste', hint: 'Ctrl+V', act: () => void paste() }] : []),
    null,
    { label: 'Add this folder to favourites', act: () => onFavourite(path) },
    { label: 'Refresh', hint: 'F5', act: filesChanged },
    { label: 'Show in File Explorer', act: () => void run(() => api.reveal(path)) },
  ]

  const dropdown = (e: { currentTarget: HTMLElement }, items: (MenuItem | null)[]) => {
    const r = e.currentTarget.getBoundingClientRect()
    setDrop2({ x: r.left, y: r.bottom + 4, items })
  }
  const newMenu: MenuItem[] = [{ label: 'Folder', act: () => create(true) }, { label: 'Text file', act: () => create(false) }]
  const sortMenu = (Object.keys(SORT_NAMES) as FileSort[]).map(k => ({ label: SORT_NAMES[k], hint: sort === k ? '✓' : '', act: () => { setSort(k); top() } }))
  const viewMenu: (MenuItem | null)[] = [
    ...(Object.keys(VIEW_NAMES) as View[]).map(k => ({ label: VIEW_NAMES[k], hint: view === k ? '✓' : '', act: () => { setView(k); top() } })),
    null,
    { label: 'Hidden files', hint: hidden ? '✓' : '', act: () => setHidden(!hidden) },
  ]
  const tool = (label: string, Icon: typeof Copy, act: () => void, off = false) => (
    <Button variant="ghost" aria-label={label} title={label} disabled={off} onClick={act}><Icon size={17} /></Button>
  )
  const shown = chosen.length === 1 ? chosen[0] : undefined

  const cell = (i: FileItem, at: number, style: React.CSSProperties) => {
    const on = picked.has(i.path)
    return (
      <div key={i.path} role="option" aria-selected={on} title={`${i.name}\n${kindOf(i)}${i.isDir ? '' : `, ${bytes(i.size)}`}`} draggable
        onDragStart={e => {
          const paths = on ? chosenPaths() : [i.path]
          if (!on) pick(i.path)
          e.dataTransfer.setData(DRAG, JSON.stringify(paths))
          e.dataTransfer.effectAllowed = 'copyMove'
        }}
        {...(i.isDir ? drop(i.path) : {})}
        onClick={e => { pick(i.path, e.ctrlKey || e.metaKey, e.shiftKey); list.current?.focus({ preventScroll: true }) }}
        onDoubleClick={() => void open(i)}
        onContextMenu={e => { e.preventDefault(); e.stopPropagation(); if (!on) pick(i.path); else setCursor(i.path); setMenu({ x: e.clientX, y: e.clientY, on: i }) }}
        style={style} data-index={at}
        className={`absolute cursor-default rounded-xl border transition-colors ${grid ? 'flex flex-col items-center gap-1.5 px-1 pt-2 text-center' : 'flex items-center gap-3 px-2'} ${on ? 'border-accent bg-strong/25' : 'border-transparent hover:bg-hover'} ${i.hidden || (clipboard.cut && clipboard.paths.includes(i.path)) ? 'opacity-50' : ''}`}>
        <ItemIcon item={i} size={shape.icon} />
        {grid ? <span className="line-clamp-2 w-full text-xs break-all">{i.name}</span> : <>
          <span className="min-w-0 flex-1">
            <span className="block truncate">{i.name}</span>
            {found && <span className="block truncate text-xs text-muted">{i.path}</span>}
          </span>
          <span className="hidden w-40 truncate text-xs text-muted lg:block">{when(i.modified)}</span>
          <span className="hidden w-28 truncate text-xs text-muted xl:block">{kindOf(i)}</span>
          <span className="w-18 text-right text-xs tabular-nums text-muted">{i.isDir ? '' : bytes(i.size)}</span>
        </>}
      </div>
    )
  }

  return (
    <section onFocusCapture={onActivate} onPointerDown={onActivate}
      className={`card flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border ${active ? 'border-accent/60' : 'border-line'}`}>
      <div className="flex items-center gap-1 px-2 pt-2">
        {tool('Back', ArrowLeft, () => step('back'), !history.back.length)}
        {tool('Forward', ArrowRight, () => step('forward'), !history.forward.length)}
        {tool('Up one folder', ArrowUp, () => up?.(), !up)}
        {tool('Refresh', RefreshCw, filesChanged)}
        <div className="flex h-9 min-w-0 flex-[2] items-center gap-1 rounded-lg border border-line bg-bg/60 px-2">
          <Monitor size={15} className="shrink-0 text-muted" aria-hidden />
          {address === undefined ? (
            <nav ref={bar} aria-label="Folder path" className="flex min-w-0 flex-1 items-center overflow-x-auto [scrollbar-width:none]" onClick={e => { if (e.target === e.currentTarget) setAddress(path) }}>
              {trail.map(c => (
                <span key={c.path} {...drop(c.path)} className="flex items-center">
                  <ChevronRight size={13} className="shrink-0 text-muted" aria-hidden />
                  <button type="button" className="rounded px-1.5 py-0.5 whitespace-nowrap hover:bg-hover" onClick={() => go(c.path)}>{c.label}</button>
                </span>
              ))}
            </nav>
          ) : (
            <form className="min-w-0 flex-1" onSubmit={e => { e.preventDefault(); go(address.trim().replace(/^"|"$/g, '')); setAddress(undefined) }}>
              <input autoFocus className="w-full bg-transparent outline-none select-text" aria-label="Folder path" value={address}
                onChange={e => setAddress(e.target.value)} onBlur={() => setAddress(undefined)} onKeyDown={e => { if (e.key === 'Escape') setAddress(undefined) }} />
            </form>
          )}
        </div>
        <form className="flex h-9 min-w-32 flex-1 items-center gap-2 rounded-lg border border-line bg-bg/60 px-2" onSubmit={e => { e.preventDefault(); void runSearch() }}>
          <input ref={searchBox} className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted" aria-label="Filter or search"
            placeholder={`Search ${trail.at(-1)?.label ?? ''}`} title="Typing filters this folder. Enter searches inside folders too."
            value={query} onChange={e => { setQuery(e.target.value); setFound(undefined); top() }}
            onKeyDown={e => {
              if (e.key !== 'Escape' && e.key !== 'ArrowDown') return
              e.preventDefault()
              if (e.key === 'Escape') { setQuery(''); setFound(undefined) } else if (items[0]) pick(items[0].path)
              list.current?.focus({ preventScroll: true })
            }} />
          {searching ? <button type="button" className="text-xs text-muted" onClick={() => run(api.cancelSearch)}>Stop</button>
            : <Search size={14} className="text-muted" aria-hidden />}
        </form>
      </div>
      <div className="flex flex-wrap items-center gap-0.5 border-b border-line px-2 py-1.5">
        <Button variant="primary" onClick={e => dropdown(e, newMenu)}><Plus size={15} aria-hidden />New</Button>
        <span className="mx-1 h-5 w-px bg-line" />
        {tool('Cut (Ctrl+X)', Scissors, () => copy(true), !chosen.length)}
        {tool('Copy (Ctrl+C)', Copy, () => copy(false), !chosen.length)}
        {tool('Paste (Ctrl+V)', ClipboardPaste, () => void paste(), !clipboard.paths.length)}
        {tool('Rename (F2)', Pencil, () => rename(), !current || chosen.length !== 1)}
        {tool('Preview (Space)', Eye, () => setLooking(true), !current)}
        {tool('Move to Recycle Bin (Del)', Trash2, () => void recycle(), !chosen.length)}
        <span className="mx-1 h-5 w-px bg-line" />
        <Button variant="ghost" onClick={e => dropdown(e, sortMenu)}><ArrowDownUp size={15} aria-hidden />Sort</Button>
        <Button variant="ghost" onClick={e => dropdown(e, viewMenu)}><LayoutGrid size={15} aria-hidden />View</Button>
        <Button variant="ghost" className="ml-auto" aria-pressed={details} onClick={() => setDetails(!details)}><PanelRight size={15} aria-hidden />Details</Button>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          {!grid && !found && (
            <div className="flex gap-3 border-b border-line px-4 py-1 text-xs text-muted">
              <button type="button" className="flex-1 text-left" onClick={() => setSort('name')}>Name</button>
              <button type="button" className="hidden w-40 text-left lg:block" onClick={() => setSort('modified')}>Date modified</button>
              <button type="button" className="hidden w-28 text-left xl:block" onClick={() => setSort('type')}>Type</button>
              <button type="button" className="w-18 text-right" onClick={() => setSort('size')}>Size</button>
            </div>
          )}
          <div ref={list} tabIndex={0} role="listbox" aria-label={`Files in ${path}`} aria-multiselectable onKeyDown={keys}
            onScroll={e => setScroll(e.currentTarget.scrollTop)} {...drop(path)}
            onContextMenu={e => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }) }}
            onClick={e => { if (e.target === e.currentTarget) setPicked(new Set()) }}
            className="min-h-0 flex-1 overflow-y-auto px-2 py-1 outline-none">
            <State loading={!listing && !error} error={error}
              empty={!!source && !items.length && (needle ? 'No matches.' : 'This folder is empty.')}>
              <div className="relative" style={{ height }}>
                {rowsOnScreen(rows, scroll, size.height).map(r => r.title ? (
                  <h2 key={r.title} className="absolute inset-x-0 flex items-center gap-3 px-2 text-xs font-semibold" style={{ top: r.top, height: r.height }}>
                    {r.title}<span className="h-px flex-1 bg-line" />
                  </h2>
                ) : items.slice(r.start, r.end).map((i, n) => cell(i, r.start + n, grid
                  ? { top: r.top, left: `${n * (100 / columns)}%`, width: `calc(${100 / columns}% - 4px)`, height: r.height - 4 }
                  : { top: r.top, left: 0, right: 0, height: r.height })))}
              </div>
            </State>
          </div>
        </div>
        {details && (
          <aside aria-label="Details" className="hidden w-64 shrink-0 flex-col gap-3 overflow-y-auto border-l border-line p-4 lg:flex">
            {shown ? (
              <>
                <div className="grid h-44 place-items-center rounded-xl bg-bg/50"><ItemIcon key={shown.path} item={shown} size={160} /></div>
                <h2 className="text-base font-semibold break-all">{shown.name}</h2>
                <dl className="space-y-1.5 text-xs">
                  {[['Type', kindOf(shown)], ...(shown.isDir ? [] : [['Size', bytes(shown.size)]]), ['Modified', when(shown.modified)], ['Location', shown.path]].map(([k, v]) => (
                    <div key={k}><dt className="text-muted">{k}</dt><dd className="break-all select-text">{v}</dd></div>
                  ))}
                </dl>
                <Button variant="primary" onClick={() => void open(shown)}>Open</Button>
              </>
            ) : (
              <p className="mt-10 text-center text-muted">{chosen.length > 1
                ? `${chosen.length} items selected, ${bytes(chosen.reduce((n, i) => n + i.size, 0))}` : 'Select a file to see its details.'}</p>
            )}
          </aside>
        )}
      </div>
      <footer role="status" className="flex items-center gap-2 border-t border-line px-3 py-1 text-xs text-muted">
        <span className="flex-1">
          {searching ? 'Searching…' : `${items.length} items`}{source?.truncated ? ' (not all shown)' : ''}
          {chosen.length > 0 && ` · ${chosen.length} selected`}
        </span>
        <button type="button" aria-label="Details view" className={view === 'details' ? 'text-accent' : ''} onClick={() => setView('details')}><List size={15} /></button>
        <button type="button" aria-label="Icon view" className={view !== 'details' ? 'text-accent' : ''} onClick={() => setView('tiles')}><LayoutGrid size={15} /></button>
      </footer>

      {drop2 && <ContextMenu x={drop2.x} y={drop2.y} items={drop2.items} onClose={() => setDrop2(undefined)} />}
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menuItems(menu.on)} onClose={() => setMenu(undefined)} />}
      {naming && <NameDialog title={naming.title} initial={naming.initial}
        onDone={name => { setNaming(undefined); if (name) void naming.done(name) }} />}
      {looking && current && <QuickLook item={current} onMove={by => moveTo(index + by)} onClose={() => setLooking(false)}
        onOpen={() => { setLooking(false); void open(current) }} />}
    </section>
  )
}
