import { Channel, invoke } from '@tauri-apps/api/core'
import type * as T from './types'

/** The only bridge to the backend. Each entry maps to one permitted command. */
export const api = {
  disks: () => invoke<T.Disk[]>('get_disks'),
  reveal: (path: string) => invoke<void>('reveal_path', { path }),
  duplicateFolders: () => invoke<T.DuplicateFolder[]>('duplicate_folders'),
  listDir: (path: string) => invoke<T.Listing>('list_dir', { path }),
  previewText: (path: string) => invoke<string | null>('preview_text', { path }),
  sha256: (path: string) => invoke<string>('file_sha256', { path }),
  searchFiles: (root: string, query: string) => invoke<T.Listing>('search_files', { root, query }),
  cancelSearch: () => invoke<void>('cancel_search'),
  openFile: (path: string, confirmed: boolean) => invoke<void>('open_file', { path, confirmed }),
  recycle: (paths: string[]) => invoke<void>('recycle_items', { paths }),
  transfer: (sources: string[], dest: string, moveThem: boolean) => invoke<void>('transfer_items', { sources, dest, moveThem }),
  rename: (path: string, name: string) => invoke<void>('rename_item', { path, name }),
  newItem: (dir: string, name: string, folder: boolean) => invoke<void>('new_item', { dir, name, folder }),
  compress: (paths: string[], dest: string) => invoke<string>('compress_items', { paths, dest }),
  extract: (path: string) => invoke<string>('extract_zip', { path }),
  allowMedia: (path: string) => invoke<void>('allow_media', { path }),
  thumbnail: (path: string, modified: number, size: number) => invoke<string>('thumbnail', { path, modified, size }),
  checkUpdate: () => invoke<T.Update | null>('check_update'),
  installUpdate: (onProgress: (p: T.UpdateProgress) => void) => {
    const progress = new Channel<T.UpdateProgress>()
    progress.onmessage = onProgress
    return invoke<void>('install_update', { progress })
  },
}

