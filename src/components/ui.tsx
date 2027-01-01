import type { ButtonHTMLAttributes, ReactNode } from 'react'

export function Card({ title, aside, children, className = '' }: { title?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card rounded-2xl border border-line p-4 ${className}`}>
      {(title || aside) && (
        <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{title}</h2>
          {aside}
        </header>
      )}
      {children}
    </section>
  )
}

const variants = {
  default: 'border border-line bg-card hover:bg-hover',
  primary: 'bg-strong text-white hover:brightness-110',
  danger: 'border border-line text-danger hover:bg-hover',
  ghost: 'text-muted hover:bg-hover hover:text-text',
}

export function Button({ variant = 'default', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  return (
    <button type="button" {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 transition disabled:pointer-events-none disabled:opacity-40 ${variants[variant]} ${className}`} />
  )
}

export const inputClass = 'rounded-lg border border-line bg-bg px-3 py-1.5 placeholder:text-muted'

export function Meter({ value, label }: { value: number; label: string }) {
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)}
      className="h-1.5 overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}

export const Note = ({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'danger' | 'warn' }) => (
  <p role={tone === 'danger' ? 'alert' : undefined}
    className={{ muted: 'text-muted', danger: 'text-danger', warn: 'text-warn' }[tone]}>{children}</p>
)

/** Covers loading, failure and empty results in one place. */
export function State({ loading, error, empty, children }: { loading?: boolean; error?: string; empty?: string | false; children?: ReactNode }) {
  if (error) return <Note tone="danger">{error}</Note>
  if (loading) return <Note>Loading…</Note>
  if (empty) return <Note>{empty}</Note>
  return <>{children}</>
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: readonly T[]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="flex gap-1" role="group">
      {tabs.map(t => (
        <Button key={t} variant={t === value ? 'primary' : 'ghost'} aria-pressed={t === value} onClick={() => onChange(t)}>{t}</Button>
      ))}
    </div>
  )
}
