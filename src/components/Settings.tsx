import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useStored } from '../lib/fileStore'
import { ACCENTS, type Accent, type Theme } from '../lib/settings'
import { SHORTCUTS } from '../lib/shortcuts'
import { Button, Tabs } from './ui'

export type Page = 'General' | 'Shortcuts'
const SWATCH: Record<Accent, string> = { violet: '#6f4be6', blue: '#2563eb', teal: '#0f766e', rose: '#be185d', amber: '#b45309' }

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line py-3">
      <div><p className="font-semibold">{label}</p>{hint && <p className="text-xs text-muted">{hint}</p>}</div>
      {children}
    </div>
  )
}

function Check({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="block">
      <Row label={label} hint={hint}><input type="checkbox" className="size-4" checked={value} onChange={e => onChange(e.target.checked)} /></Row>
    </label>
  )
}

export function Settings({ page, onPage, onClose, updates }: {
  page: Page; onPage: (p: Page) => void; onClose: () => void; updates: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [theme, setTheme] = useStored<Theme>('xora.theme', 'system')
  const [accent, setAccent] = useStored<Accent>('xora.accent', 'violet')
  const [view, setView] = useStored('xora.view', 'tiles')
  const [hidden, setHidden] = useStored('ctrl.hidden', false)
  const [details, setDetails] = useStored('xora.details', true)
  const [askRecycle, setAskRecycle] = useStored('xora.confirmRecycle', true)
  useEffect(() => { dialog.current?.showModal() }, [])

  return (
    <dialog ref={dialog} aria-label="Settings" onCancel={e => { e.preventDefault(); onClose() }}
      onClick={e => { if (e.target === dialog.current) onClose() }}
      className="palette m-auto w-[min(34rem,92vw)] rounded-2xl border border-line bg-card p-0 text-text shadow-2xl">
      <div className="flex h-[min(32rem,80vh)] flex-col">
        <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2">
          <h2 className="text-base font-semibold">Settings</h2>
          <Tabs tabs={['General', 'Shortcuts'] as const} value={page} onChange={onPage} />
          <Button variant="ghost" aria-label="Close settings" onClick={onClose}><X size={16} /></Button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-2">
          {page === 'General' ? (
            <>
              <Row label="Theme">
                <div className="[&_button]:capitalize"><Tabs tabs={['system', 'dark', 'light'] as const} value={theme} onChange={setTheme} /></div>
              </Row>
              <Row label="Accent colour">
                <div className="flex gap-2" role="group" aria-label="Accent colour">
                  {ACCENTS.map(a => (
                    <button key={a} type="button" aria-label={a} title={a} aria-pressed={a === accent} onClick={() => setAccent(a)}
                      className={`size-6 rounded-full ${a === accent ? 'ring-2 ring-text ring-offset-2 ring-offset-bg' : ''}`} style={{ background: SWATCH[a] }} />
                  ))}
                </div>
              </Row>
              <Row label="Default view">
                <select className="rounded-lg border border-line bg-bg px-2 py-1" aria-label="Default view" value={view} onChange={e => setView(e.target.value)}>
                  <option value="xl">Extra large icons</option><option value="tiles">Large icons</option><option value="details">Details</option>
                </select>
              </Row>
              <Check label="Show hidden files" value={hidden} onChange={setHidden} />
              <Check label="Show details panel" hint="Shown when the window is wide enough." value={details} onChange={setDetails} />
              <Check label="Ask before recycling" hint="Recycled items can still be restored from the Recycle Bin." value={askRecycle} onChange={setAskRecycle} />
              <Row label="Updates" hint="Xora only goes online when you ask it to.">{updates}</Row>
            </>
          ) : SHORTCUTS.map(g => (
            <section key={g.group} className="py-2">
              <h3 className="pb-1 font-semibold text-accent">{g.group}</h3>
              <dl>
                {g.items.map(([keys, does]) => (
                  <div key={keys} className="flex justify-between gap-4 py-1">
                    <dt>{does}</dt>
                    <dd><kbd className="rounded-md border border-line bg-bg px-1.5 py-0.5 font-sans text-xs whitespace-nowrap">{keys}</kbd></dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </dialog>
  )
}
