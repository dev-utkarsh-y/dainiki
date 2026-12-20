import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron'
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

type StorageConfig = {
  customDataDir?: string
}

let mainWindow: BrowserWindow | null = null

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
  const filePath = await ensureDataFile()
  const tempPath = `${filePath}.tmp`
  await fs.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf8')
  await fs.rename(tempPath, filePath)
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
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl)
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('dainiki:load-data', async () => loadData())

  ipcMain.handle('dainiki:save-data', async (_event, data: DainikiData) => {
    await saveData(data)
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
  await ensureDataFile()
  registerIpcHandlers()
  createWindow()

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
