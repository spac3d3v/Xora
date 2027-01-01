import { Download, FileArchive, FileText, FileType, Film, Image, Monitor, Music, Package, FileSpreadsheet, File } from 'lucide-react'
import { api } from '../lib/api'
import { iconKey, isImage, isZip, mediaKind } from '../lib/files'
import { Thumb } from './Thumb'
import type { FileItem } from '../lib/types'

const SPECIAL = { Downloads: Download, Desktop: Monitor, Documents: FileText, Pictures: Image, Videos: Film, Music }

/** A folder drawn by Xora, so a long list needs no calls to Windows. */
export function FolderIcon({ name, size }: { name?: string; size: number }) {
  const Glyph = name ? SPECIAL[name as keyof typeof SPECIAL] : undefined
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 64 64" width={size} height={size}>
        <path d="M4 14a5 5 0 0 1 5-5h14l7 7h25a5 5 0 0 1 5 5v4H4z" fill="#d9920f" />
        <rect x="4" y="19" width="56" height="37" rx="5" fill="#ffc944" />
        <rect x="4" y="19" width="56" height="4" rx="2" fill="#ffe08a" />
      </svg>
      {Glyph && <Glyph className="absolute text-[#7a4a00]" style={{ top: size * 0.46, width: size * 0.34, height: size * 0.34 }} />}
    </span>
  )
}

function look(name: string): [typeof File, string] {
  if (isImage(name)) return [Image, '#22c55e']
  if (isZip(name) || /\.(rar|7z)$/i.test(name)) return [FileArchive, '#eab308']
  const media = mediaKind(name)
  if (media) return media === 'video' ? [Film, '#a855f7'] : [Music, '#ec4899']
  if (/\.(exe|msi)$/i.test(name)) return [Package, '#3b82f6']
  if (/\.(xlsx?|csv)$/i.test(name)) return [FileSpreadsheet, '#16a34a']
  if (/\.pdf$/i.test(name)) return [FileType, '#ef4444']
  if (/\.(docx?|txt|md)$/i.test(name)) return [FileText, '#60a5fa']
  return [File, '#94a3b8']
}

/** The picture or Windows icon of a file, with a coloured icon while it loads. */
export function ItemIcon({ item, size }: { item: FileItem; size: number }) {
  if (item.isDir) return <FolderIcon name={item.name} size={size} />
  const [Glyph, colour] = look(item.name)
  const wanted = size <= 32 ? 48 : size <= 96 ? 128 : 320
  return (
    <span className="grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <Thumb id={`${wanted}:${iconKey(item)}`} load={() => api.thumbnail(item.path, item.modified, wanted)}
        fallback={<Glyph size={size * 0.72} color={colour} strokeWidth={1.4} />} className="size-full rounded-md" />
    </span>
  )
}
