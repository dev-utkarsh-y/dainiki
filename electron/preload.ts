import { contextBridge, ipcRenderer } from 'electron'

export type DainikiData = Record<string, unknown>
export type SystemTheme = 'dark' | 'light'
export type StorageInfo = {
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
  getSystemTheme: () => Promise<SystemTheme>
  onSystemThemeChange: (callback: (theme: SystemTheme) => void) => () => void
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
}

contextBridge.exposeInMainWorld('dainikiAPI', dainikiAPI)
