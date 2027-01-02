import { Component, type ReactNode } from 'react'
import { Button } from './ui'

/** If the window ever fails to draw, offer a way back instead of a blank screen. */
export class Recover extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }

  render() {
    if (!this.state.failed) return this.props.children
    const reset = () => {
      // Only where Xora was; favourites and settings are kept.
      try { for (const key of ['xora.tabs', 'xora.tab', 'xora.split']) localStorage.removeItem(key) } catch { /* nothing saved */ }
      location.reload()
    }
    return (
      <div className="grid h-full place-content-center gap-3 p-8 text-center">
        <h1 className="text-lg font-semibold">Xora could not show this window</h1>
        <p className="text-muted">Start again from Home. Your files and favourites are not changed.</p>
        <Button variant="primary" onClick={reset}>Start from Home</Button>
      </div>
    )
  }
}
