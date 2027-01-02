import { useEffect } from 'react'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useStored } from './fileStore'

export type Theme = 'system' | 'dark' | 'light'
export const ACCENTS = ['violet', 'blue', 'teal', 'rose', 'amber'] as const
export type Accent = (typeof ACCENTS)[number]

/** Applies the chosen theme and accent to the page and the window material. */
export function useAppearance() {
  const [theme] = useStored<Theme>('xora.theme', 'system')
  const [accent] = useStored<Accent>('xora.accent', 'violet')

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: light)')
    const apply = () => {
      document.documentElement.dataset.theme = theme === 'system' ? (media.matches ? 'light' : 'dark') : theme
    }
    apply()
    media.addEventListener('change', apply)
    // The title bar and Mica follow too. Not worth an error if Windows refuses.
    try { void getCurrentWindow().setTheme(theme === 'system' ? null : theme).catch(() => {}) } catch { /* not in a window */ }
    return () => media.removeEventListener('change', apply)
  }, [theme])

  useEffect(() => { document.documentElement.dataset.accent = accent }, [accent])
}
