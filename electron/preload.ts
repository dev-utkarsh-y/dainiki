import { contextBridge, ipcRenderer } from 'electron'

export type DainikiData = Record<string, unknown>
export type SystemTheme = 'dark' | 'light'
export type StorageInfo = {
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
  getSystemTheme: () => Promise<SystemTheme>
  onSystemThemeChange: (callback: (theme: SystemTheme) => void) => () => void
  getAppVersion: () => Promise<string>
  setAutoDownloadUpdates: (enabled: boolean) => Promise<void>
  getUpdateStatus: () => Promise<UpdateStatus>
  checkForUpdates: () => Promise<void>
  downloadUpdate: () => Promise<void>
  quitAndInstall: () => Promise<void>
  onUpdateStatus: (callback: (status: UpdateStatus) => void) => () => void
}

const dainikiAPI: DainikiAPI = {
  loadData: () => ipcRenderer.invoke('dainiki:load-data'),
  saveData: (data) => ipcRenderer.invoke('dainiki:save-data', data),
  saveDataSync: (data) => ipcRenderer.sendSync('dainiki:save-data-sync', data) as boolean,
  exportBackup: (data) => ipcRenderer.invoke('dainiki:export-backup', data),
  importBackup: () => ipcRenderer.invoke('dainiki:import-backup'),
  getDataPath: () => ipcRenderer.invoke('dainiki:get-data-path'),
  openDataFolder: () => ipcRenderer.invoke('dainiki:open-data-folder'),
  getStorageInfo: () => ipcRenderer.invoke('dainiki:get-storage-info'),
  changeStorageLocation: () => ipcRenderer.invoke('dainiki:change-storage-location'),
  resetStorageLocation: () => ipcRenderer.invoke('dainiki:reset-storage-location'),
  getSystemTheme: () => ipcRenderer.invoke('dainiki:get-system-theme'),
  onSystemThemeChange: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, theme: SystemTheme) => {
      callback(theme)
    }
    ipcRenderer.on('dainiki:system-theme-changed', listener)
    return () => {
      ipcRenderer.removeListener('dainiki:system-theme-changed', listener)
    }
  },
  getAppVersion: () => ipcRenderer.invoke('dainiki:get-app-version'),
  setAutoDownloadUpdates: (enabled) => ipcRenderer.invoke('dainiki:set-auto-download-updates', enabled),
  getUpdateStatus: () => ipcRenderer.invoke('dainiki:get-update-status'),
  checkForUpdates: () => ipcRenderer.invoke('dainiki:check-for-updates'),
  downloadUpdate: () => ipcRenderer.invoke('dainiki:download-update'),
  quitAndInstall: () => ipcRenderer.invoke('dainiki:quit-and-install'),
  onUpdateStatus: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, status: UpdateStatus) => {
      callback(status)
    }
    ipcRenderer.on('dainiki:update-status', listener)
    return () => {
      ipcRenderer.removeListener('dainiki:update-status', listener)
    }
  },
}

contextBridge.exposeInMainWorld('dainikiAPI', dainikiAPI)
