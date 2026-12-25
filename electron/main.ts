import { app, BrowserWindow, dialog, ipcMain, nativeTheme, session, shell } from 'electron'
import log from 'electron-log'
import { autoUpdater } from 'electron-updater'
import fsSync from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'

export type DainikiData = Record<string, unknown>

const APP_TITLE = 'Dainikī — The daily journal'
const DATA_FILE_NAME = 'dainiki-data.json'
const STORAGE_CONFIG_NAME = 'storage-config.json'
const DARK_BG = '#0F0F11'
const LIGHT_BG = '#F8F8FA'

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

type StorageConfig = {
  customDataDir?: string
}

let mainWindow: BrowserWindow | null = null
let saveQueue: Promise<void> = Promise.resolve()
let latestUpdateStatus: UpdateStatus = { state: 'idle' }
let availableUpdateVersion: string | undefined

function sendUpdateStatus(status: UpdateStatus): void {
  latestUpdateStatus = status
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send('dainiki:update-status', status)
  }
}

function setupAutoUpdater(): void {
  log.transports.file.level = 'info'
  autoUpdater.logger = log
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('checking-for-update', () => {
    sendUpdateStatus({ state: 'checking' })
  })

  autoUpdater.on('update-not-available', () => {
    sendUpdateStatus({ state: 'up-to-date' })
  })

  autoUpdater.on('update-available', (info) => {
    availableUpdateVersion = info.version
    sendUpdateStatus({ state: 'available', version: info.version })
  })

  autoUpdater.on('download-progress', (progress) => {
    sendUpdateStatus({
      state: 'downloading',
      percent: Math.round(progress.percent),
      version: availableUpdateVersion,
    })
  })

  autoUpdater.on('update-downloaded', (info) => {
    availableUpdateVersion = info.version
    sendUpdateStatus({ state: 'downloaded', version: info.version })
  })

  autoUpdater.on('error', (err) => {
    log.error('Auto-update error:', err)
    sendUpdateStatus({
      state: 'error',
      message: err instanceof Error ? err.message : String(err),
    })
  })
}

function isPlainObject(value: unknown): value is DainikiData {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function getStorageConfigPath(): string {
  return path.join(app.getPath('userData'), STORAGE_CONFIG_NAME)
}

async function readStorageConfig(): Promise<StorageConfig> {
  try {
    const raw = await fs.readFile(getStorageConfigPath(), 'utf8')
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      const dir = (parsed as { customDataDir?: unknown }).customDataDir
      if (typeof dir === 'string' && dir.trim()) {
        return { customDataDir: dir.trim() }
      }
    }
  } catch {
    // Config does not exist or is invalid; fall back to default userData.
  }
  return {}
}

async function writeStorageConfig(config: StorageConfig): Promise<void> {
  const configPath = getStorageConfigPath()
  await fs.mkdir(path.dirname(configPath), { recursive: true })
  const tempPath = `${configPath}.tmp`
  await fs.writeFile(tempPath, JSON.stringify(config, null, 2), 'utf8')
  await fs.rename(tempPath, configPath)
}

async function resolveDataDir(): Promise<StorageInfo> {
  const defaultDir = app.getPath('userData')
  const { customDataDir } = await readStorageConfig()
  if (customDataDir) {
    try {
      const stat = await fs.stat(customDataDir)
      if (stat.isDirectory()) {
        await fs.access(customDataDir, fs.constants.R_OK | fs.constants.W_OK)
        const isCustom = path.resolve(customDataDir) !== path.resolve(defaultDir)
        return { currentDir: customDataDir, defaultDir, isCustom }
      }
    } catch {
      // Custom directory unavailable; fall back safely to default userData.
    }
  }
  return { currentDir: defaultDir, defaultDir, isCustom: false }
}

async function getDataFilePath(): Promise<string> {
  const { currentDir } = await resolveDataDir()
  return path.join(currentDir, DATA_FILE_NAME)
}

async function copyDataFileIfExists(fromFile: string, toFile: string): Promise<void> {
  if (path.resolve(fromFile) === path.resolve(toFile)) return
  try {
    await fs.access(fromFile)
  } catch {
    return
  }
  await fs.mkdir(path.dirname(toFile), { recursive: true })
  try {
    const existingRaw = await fs.readFile(toFile, 'utf8')
    const trimmed = existingRaw.trim()
    if (trimmed && trimmed !== 'null') {
      const backupPath = path.join(path.dirname(toFile), `dainiki-data.backup-${Date.now()}.json`)
      await fs.copyFile(toFile, backupPath)
    }
  } catch {
    // Destination file does not exist yet; no backup needed.
  }
  const tempPath = `${toFile}.tmp`
  await fs.copyFile(fromFile, tempPath)
  await fs.rename(tempPath, toFile)
}

function getSystemTheme(): 'dark' | 'light' {
  return nativeTheme.shouldUseDarkColors ? 'dark' : 'light'
}

function getThemeBackground(): string {
  return nativeTheme.shouldUseDarkColors ? DARK_BG : LIGHT_BG
}

async function ensureDataFile(): Promise<string> {
  const filePath = await getDataFilePath()
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  try {
    await fs.access(filePath)
  } catch {
    await fs.writeFile(filePath, 'null\n', 'utf8')
  }
  return filePath
}

async function loadData(): Promise<DainikiData | null> {
  const filePath = await ensureDataFile()
  try {
    const raw = await fs.readFile(filePath, 'utf8')
    const trimmed = raw.trim()
    if (!trimmed) return null
    const parsed: unknown = JSON.parse(trimmed)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null
    }
    return parsed as DainikiData
  } catch {
    return null
  }
}

async function saveData(data: DainikiData): Promise<void> {
  if (!isPlainObject(data)) {
    throw new Error('Invalid workspace payload')
  }
  const writeTask = saveQueue.then(async () => {
    const filePath = await ensureDataFile()
    const tempPath = `${filePath}.tmp`
    await fs.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf8')
    await fs.rename(tempPath, filePath)
  })
  saveQueue = writeTask.catch(() => {})
  return writeTask
}

function resolveDataDirSync(): string {
  const defaultDir = app.getPath('userData')
  try {
    const raw = fsSync.readFileSync(getStorageConfigPath(), 'utf8')
    const parsed: unknown = JSON.parse(raw)
    if (isPlainObject(parsed) && typeof parsed.customDataDir === 'string' && parsed.customDataDir.trim()) {
      const customDir = parsed.customDataDir.trim()
      const stat = fsSync.statSync(customDir)
      if (stat.isDirectory()) {
        fsSync.accessSync(customDir, fsSync.constants.R_OK | fsSync.constants.W_OK)
        return customDir
      }
    }
  } catch {
    // Fall back safely to default userData.
  }
  return defaultDir
}

function saveDataSync(data: DainikiData): boolean {
  if (!isPlainObject(data)) return false
  try {
    const dir = resolveDataDirSync()
    fsSync.mkdirSync(dir, { recursive: true })
    const filePath = path.join(dir, DATA_FILE_NAME)
    const tempPath = `${filePath}.sync.tmp`
    fsSync.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8')
    fsSync.renameSync(tempPath, filePath)
    return true
  } catch {
    return false
  }
}

function createWindow(): void {
  const iconPath = path.join(__dirname, '../build/icon.png')
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 640,
    title: APP_TITLE,
    icon: iconPath,
    autoHideMenuBar: true,
    backgroundColor: getThemeBackground(),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  const devServerUrl = process.env.VITE_DEV_SERVER_URL
  const devOrigin = devServerUrl ? new URL(devServerUrl).origin : null

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file://') || (devOrigin && url.startsWith(devOrigin))) return
    event.preventDefault()
  })

  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl)
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('dainiki:load-data', async () => loadData())

  ipcMain.handle('dainiki:save-data', async (_event, data: DainikiData) => {
    if (!isPlainObject(data)) {
      throw new Error('Invalid workspace payload')
    }
    await saveData(data)
  })

  ipcMain.on('dainiki:save-data-sync', (event, data: DainikiData) => {
    event.returnValue = saveDataSync(data)
  })

  ipcMain.handle('dainiki:export-backup', async (_event, data: DainikiData) => {
    const parent = BrowserWindow.getFocusedWindow() ?? mainWindow ?? undefined
    const options: Electron.SaveDialogOptions = {
      title: 'Export Dainikī Backup',
      defaultPath: path.join(app.getPath('documents'), 'dainiki-backup.json'),
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
    }
    const result = parent
      ? await dialog.showSaveDialog(parent, options)
      : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return false
    await fs.writeFile(result.filePath, JSON.stringify(data, null, 2), 'utf8')
    return true
  })

  ipcMain.handle('dainiki:import-backup', async () => {
    const parent = BrowserWindow.getFocusedWindow() ?? mainWindow ?? undefined
    const options: Electron.OpenDialogOptions = {
      title: 'Import Dainikī Backup',
      properties: ['openFile'],
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
    }
    const result = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return null
    try {
      const raw = await fs.readFile(result.filePaths[0], 'utf8')
      const parsed: unknown = JSON.parse(raw)
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return null
      }
      return parsed as DainikiData
    } catch {
      return null
    }
  })

  ipcMain.handle('dainiki:get-data-path', async () => ensureDataFile())

  ipcMain.handle('dainiki:open-data-folder', async () => {
    const filePath = await ensureDataFile()
    shell.showItemInFolder(filePath)
  })

  ipcMain.handle('dainiki:get-storage-info', async () => resolveDataDir())

  ipcMain.handle('dainiki:change-storage-location', async () => {
    const { currentDir, defaultDir } = await resolveDataDir()
    const parent = BrowserWindow.getFocusedWindow() ?? mainWindow ?? undefined
    const options: Electron.OpenDialogOptions = {
      title: 'Choose Storage Location',
      defaultPath: currentDir,
      properties: ['openDirectory', 'createDirectory'],
    }
    const result = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return null

    const nextDir = result.filePaths[0]
    const currentFile = path.join(currentDir, DATA_FILE_NAME)
    const nextFile = path.join(nextDir, DATA_FILE_NAME)
    await copyDataFileIfExists(currentFile, nextFile)

    const isDefault = path.resolve(nextDir) === path.resolve(defaultDir)
    await writeStorageConfig(isDefault ? {} : { customDataDir: nextDir })
    await ensureDataFile()
    return resolveDataDir()
  })

  ipcMain.handle('dainiki:reset-storage-location', async () => {
    const { currentDir, defaultDir } = await resolveDataDir()
    if (path.resolve(currentDir) !== path.resolve(defaultDir)) {
      const currentFile = path.join(currentDir, DATA_FILE_NAME)
      const defaultFile = path.join(defaultDir, DATA_FILE_NAME)
      await copyDataFileIfExists(currentFile, defaultFile)
    }
    await writeStorageConfig({})
    await ensureDataFile()
    return resolveDataDir()
  })

  ipcMain.handle('dainiki:get-system-theme', () => getSystemTheme())

  ipcMain.handle('dainiki:get-update-status', () => latestUpdateStatus)

  ipcMain.handle('dainiki:get-app-version', () => app.getVersion())

  ipcMain.handle('dainiki:set-auto-download-updates', (_event, enabled: boolean) => {
    autoUpdater.autoDownload = Boolean(enabled)
  })

  ipcMain.handle('dainiki:check-for-updates', async () => {
    if (!app.isPackaged) {
      sendUpdateStatus({ state: 'error', message: 'Update checks require a packaged build.' })
      return
    }
    try {
      await autoUpdater.checkForUpdates()
    } catch (err) {
      log.error('Check for updates failed:', err)
      sendUpdateStatus({
        state: 'error',
        message: err instanceof Error ? err.message : String(err),
      })
    }
  })

  ipcMain.handle('dainiki:download-update', async () => {
    if (!app.isPackaged) return
    try {
      await autoUpdater.downloadUpdate()
    } catch (err) {
      log.error('Download update failed:', err)
      sendUpdateStatus({
        state: 'error',
        message: err instanceof Error ? err.message : String(err),
      })
    }
  })

  ipcMain.handle('dainiki:quit-and-install', () => {
    autoUpdater.quitAndInstall()
  })
}

nativeTheme.on('updated', () => {
  const theme = getSystemTheme()
  const bg = getThemeBackground()
  for (const win of BrowserWindow.getAllWindows()) {
    win.setBackgroundColor(bg)
    win.webContents.send('dainiki:system-theme-changed', theme)
  }
})

app.whenReady().then(async () => {
  if (!process.env.VITE_DEV_SERVER_URL) {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self';",
          ],
        },
      })
    })
  }
  await ensureDataFile()
  setupAutoUpdater()
  registerIpcHandlers()
  createWindow()

  const initialData = await loadData()
  if (
    initialData &&
    isPlainObject(initialData.preferences) &&
    typeof initialData.preferences.autoDownloadUpdates === 'boolean'
  ) {
    autoUpdater.autoDownload = initialData.preferences.autoDownloadUpdates
  }

  if (app.isPackaged) {
    void autoUpdater.checkForUpdates().catch((err) => {
      log.error('Startup update check failed:', err)
      sendUpdateStatus({
        state: 'error',
        message: err instanceof Error ? err.message : String(err),
      })
    })
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
