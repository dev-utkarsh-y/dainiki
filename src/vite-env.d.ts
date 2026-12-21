/// <reference types="vite/client" />

export type DainikiData = Record<string, unknown>

export interface StorageInfo {
  currentDir: string
  defaultDir: string
  isCustom: boolean
}

export interface DainikiAPI {
  loadData: () => Promise<DainikiData | null>
  saveData: (data: DainikiData) => Promise<void>
  saveDataSync: (data: DainikiData) => boolean
  exportBackup: (data: DainikiData) => Promise<boolean>
  importBackup: () => Promise<DainikiData | null>
  getDataPath: () => Promise<string>
  openDataFolder: () => Promise<void>
  getStorageInfo: () => Promise<StorageInfo>
  changeStorageLocation: () => Promise<StorageInfo | null>
  resetStorageLocation: () => Promise<StorageInfo>
  getSystemTheme: () => Promise<'dark' | 'light'>
  onSystemThemeChange: (callback: (theme: 'dark' | 'light') => void) => () => void
}

declare global {
  interface Window {
    dainikiAPI?: DainikiAPI
  }
}
