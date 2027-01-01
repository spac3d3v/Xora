import { createContext, useContext } from 'react'

export interface Store {
  /** Runs an action and reports the real outcome. */
  run: (action: () => Promise<unknown>, success?: string) => Promise<boolean>
  confirm: (title: string, body: string, action: string) => Promise<boolean>
}

export const StoreContext = createContext<Store | null>(null)
export function useStore(): Store {
  const store = useContext(StoreContext)
  if (!store) throw new Error('Store missing')
  return store
}
