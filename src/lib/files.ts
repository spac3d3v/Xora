import type { FileItem } from './types'

export type FileSort = 'name' | 'size' | 'modified' | 'type'

const extension = (name: string) => (name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '')
export const isImage = (name: string) => ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp', 'heic', 'tif', 'tiff'].includes(extension(name))
const RUNS = ['exe', 'com', 'scr', 'bat', 'cmd', 'ps1', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh', 'hta', 'msi', 'msp', 'reg',
  'lnk', 'pif', 'cpl', 'jar', 'url', 'scf', 'inf', 'msc', 'appref-ms', 'application', 'gadget', 'msix', 'appx', 'iso', 'img']
/** Mirrors the backend rule, which enforces it. */
export const runsCode = (name: string) => RUNS.includes(extension(name.replace(/[. ]+$/, '')))

// One shared collator is far faster than localeCompare on large folders.
const names = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** Which rows of a long list need to exist on screen. */
export function visibleRange(scrollTop: number, height: number, row: number, count: number): [number, number] {
  const start = Math.max(0, Math.min(count, Math.floor(scrollTop / row) - 5))
  return [start, Math.min(count, Math.ceil((scrollTop + height) / row) + 5)]
}

/** Folders come first, except by date, where new files and folders mix as in Explorer. */
export function sortFiles(items: FileItem[], sort: FileSort): FileItem[] {
  const by: Record<FileSort, (a: FileItem, b: FileItem) => number> = {
    name: (a, b) => names.compare(a.name, b.name),
    size: (a, b) => b.size - a.size,
    modified: (a, b) => b.modified - a.modified,
    type: (a, b) => extension(a.name).localeCompare(extension(b.name)),
  }
  return [...items].sort((a, b) => (sort === 'modified' ? 0 : Number(b.isDir) - Number(a.isDir)) || by[sort](a, b) || by.name(a, b))
}

/** "C:\\a\\b" becomes C:\\, C:\\a and C:\\a\\b. */
export function crumbs(path: string): { label: string; path: string }[] {
  const [drive, ...rest] = path.split('\\').filter(Boolean)
  if (!drive) return []
  const out = [{ label: drive, path: `${drive}\\` }]
  rest.forEach((label, i) => out.push({ label, path: `${drive}\\${rest.slice(0, i + 1).join('\\')}` }))
  return out
}

const AUDIO = ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac']
const VIDEO = ['mp4', 'webm', 'm4v', 'mov']
export const mediaKind = (name: string) =>
  VIDEO.includes(extension(name)) ? 'video' as const : AUDIO.includes(extension(name)) ? 'audio' as const : null
export const isZip = (name: string) => extension(name) === 'zip'

/** Click, Ctrl+click and Shift+click, as in Explorer. */
export function select(order: string[], selected: Set<string>, anchor: string | undefined, target: string, ctrl: boolean, shift: boolean) {
  const a = anchor ? order.indexOf(anchor) : -1
  const b = order.indexOf(target)
  if (shift && a >= 0 && b >= 0) {
    const range = order.slice(Math.min(a, b), Math.max(a, b) + 1)
    return { selected: new Set(ctrl ? [...selected, ...range] : range), anchor }
  }
  if (ctrl) {
    const next = new Set(selected)
    if (!next.delete(target)) next.add(target)
    return { selected: next, anchor: target }
  }
  return { selected: new Set([target]), anchor: target }
}

/** The heading a file falls under when sorted by date. */
export function dateGroup(modified: number, now = new Date()): string {
  const midnight = (daysAgo: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo).getTime() / 1000
  if (modified >= midnight(0)) return 'Today'
  if (modified >= midnight(1)) return 'Yesterday'
  if (modified >= midnight((now.getDay() + 6) % 7)) return 'Earlier this week'
  if (modified >= new Date(now.getFullYear(), now.getMonth(), 1).getTime() / 1000) return 'Earlier this month'
  if (modified >= new Date(now.getFullYear(), 0, 1).getTime() / 1000) return 'Earlier this year'
  return 'A long time ago'
}

export interface Row { top: number; height: number; start: number; end: number; title?: string }

/** Rows of a grid or list, with optional group headings, positioned for drawing only what is on screen. */
export function layoutRows(count: number, columns: number, rowHeight: number, group?: (index: number) => string): Row[] {
  const rows: Row[] = []
  let top = 0, i = 0
  const add = (row: Omit<Row, 'top'>) => { rows.push({ ...row, top }); top += row.height }
  while (i < count) {
    const title = group?.(i)
    let end = count
    if (title !== undefined) {
      end = i + 1
      while (end < count && group!(end) === title) end++
      add({ height: 34, start: i, end: i, title })
    }
    for (; i < end; i += columns) add({ height: rowHeight, start: i, end: Math.min(end, i + columns) })
    i = end
  }
  return rows
}

/** The rows that overlap the screen, plus a few either side. */
export function rowsOnScreen(rows: Row[], scrollTop: number, height: number): Row[] {
  let low = 0, high = rows.length
  while (low < high) {
    const mid = (low + high) >> 1
    if (rows[mid].top + rows[mid].height < scrollTop) low = mid + 1
    else high = mid
  }
  let end = low
  while (end < rows.length && rows[end].top < scrollTop + height) end++
  return rows.slice(Math.max(0, low - 4), end + 4)
}

const KINDS: Record<string, string> = {
  exe: 'Application', msi: 'Installer', zip: 'Zip archive', rar: 'Archive', '7z': 'Archive', pdf: 'PDF document',
  doc: 'Word document', docx: 'Word document', xls: 'Spreadsheet', xlsx: 'Spreadsheet', csv: 'Spreadsheet',
  ppt: 'Presentation', pptx: 'Presentation', txt: 'Text file', md: 'Text file', lnk: 'Shortcut',
}
export function kindOf(item: { name: string; isDir: boolean }): string {
  if (item.isDir) return 'Folder'
  const e = extension(item.name)
  if (isImage(item.name)) return `${e.toUpperCase()} picture`
  const media = mediaKind(item.name)
  if (media) return `${e.toUpperCase()} ${media}`
  return KINDS[e] ?? (e ? `${e.toUpperCase()} file` : 'File')
}

/** Files of most types share one icon, so it is only asked for once per type. */
export function iconKey(item: { name: string; path: string; modified: number }): string {
  const own = isImage(item.name) || mediaKind(item.name) === 'video' || ['exe', 'lnk', 'ico', 'pdf', 'msi', 'url', ''].includes(extension(item.name))
  return own ? `${item.modified}:${item.path}` : `type:${extension(item.name)}`
}
