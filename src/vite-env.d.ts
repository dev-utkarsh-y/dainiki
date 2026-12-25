/// <reference types="vite/client" />

export type DainikiData = Record<string, unknown>

export interface StorageInfo {
  currentDir: string
  defaultDir: string
  isCustom: boolean
}

export type UpdateStatus =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'up-to-date' }
  | { state: 'available'; version: string }
  | { state: 'downloading'; percent: number; version?: string }
  | { state: 'downloaded'; version: string }
  | { state: 'error'; message: string }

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
  getAppVersion: () => Promise<string>
  setAutoDownloadUpdates: (enabled: boolean) => Promise<void>
  getUpdateStatus: () => Promise<UpdateStatus>
  checkForUpdates: () => Promise<void>
  downloadUpdate: () => Promise<void>
  quitAndInstall: () => Promise<void>
  onUpdateStatus: (callback: (status: UpdateStatus) => void) => () => void
}

declare global {
  interface Window {
    dainikiAPI?: DainikiAPI
  }
}
