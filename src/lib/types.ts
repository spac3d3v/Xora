export interface Disk { mount: string; label: string; fileSystem: string; total: number; free: number; removable: boolean }
export interface UpdateProgress { done: number; total: number | null; installing: boolean }
export interface DuplicateFolder { name: string; path: string }
export interface FileItem { name: string; path: string; isDir: boolean; size: number; modified: number; hidden: boolean }
export interface Listing { items: FileItem[]; truncated: boolean }
export interface Update { version: string; notes: string }
