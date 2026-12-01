import {
  app,
  BrowserWindow,
  globalShortcut,
  Menu,
  nativeImage,
  screen,
  Tray
} from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { IPC_CHANNELS } from '@shared/ipc'
import type { AppSettings } from '@shared/types'
import { setMainLanguage, tm } from './i18n'

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false
let currentShortcut = ''
let currentSettings: AppSettings | null = null
let cachedAppIcon: Electron.NativeImage | null = null
let isWindowExpanded = false
let restoreBounds: Electron.Rectangle | null = null

// 使用纯 JS 动态构造一枚 32x32 渐变圆角 PNG 图标，避免缺少静态图标资源报错
function createCrc32Table(): Uint32Array {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i += 1) {
    let c = i
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
}

const CRC_TABLE = createCrc32Table()

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crcBuf])
}

function generateDefaultPngIcon(): Electron.NativeImage {
  if (cachedAppIcon) {
    return cachedAppIcon
  }
  const size = 32
  const stride = size * 4 + 1
  const raw = Buffer.alloc(stride * size)
  const radius = 7

  for (let y = 0; y < size; y += 1) {
    const rowOffset = y * stride
    raw[rowOffset] = 0
    for (let x = 0; x < size; x += 1) {
      const idx = rowOffset + 1 + x * 4
      const dx = Math.max(radius - x, 0, x - (size - 1 - radius))
      const dy = Math.max(radius - y, 0, y - (size - 1 - radius))
      const dist = Math.hypot(dx, dy)
      const alpha = dist <= radius ? 255 : dist < radius + 1 ? Math.round((radius + 1 - dist) * 255) : 0

      // 左上蓝紫到右下青蓝的 Launchpad 风格渐变 + 中心 2x2 方格微光
      const t = (x + y) / (2 * (size - 1))
      let r = Math.round(56 + t * 54)
      let g = Math.round(115 + t * 90)
      let b = Math.round(248 - t * 20)

      const inDotGrid =
        ((x >= 9 && x <= 14) || (x >= 18 && x <= 23)) &&
        ((y >= 9 && y <= 14) || (y >= 18 && y <= 23))
      if (inDotGrid) {
        r = 255
        g = 255
        b = 255
      }

      raw[idx] = r
      raw[idx + 1] = g
      raw[idx + 2] = b
      raw[idx + 3] = alpha
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const idat = zlib.deflateSync(raw)
  const pngBuffer = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ])

  cachedAppIcon = nativeImage.createFromBuffer(pngBuffer)
  return cachedAppIcon
}

export function getMainWindow(): BrowserWindow | null {
  return mainWindow
}

function loadAppIcon(): Electron.NativeImage {
  if (cachedAppIcon && !cachedAppIcon.isEmpty()) {
    return cachedAppIcon
  }
  const candidates = [
    path.join(app.getAppPath(), 'resources', 'icon.png'),
    path.join(__dirname, '../../resources/icon.png'),
    path.join(process.cwd(), 'resources', 'icon.png')
  ]
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        const img = nativeImage.createFromPath(candidate)
        if (!img.isEmpty()) {
          cachedAppIcon = img
          return img
        }
      }
    } catch {
      // 忽略单路径加载失败并尝试下一候选路径
    }
  }
  return generateDefaultPngIcon()
}

function getWindowBackgroundColor(theme?: AppSettings['theme']): string {
  if (theme === 'light-glass') {
    return '#f1f5f9'
  }
  if (theme === 'aurora') {
    return '#0f172a'
  }
  return '#0d111c'
}

export function markAppQuitting(): void {
  isQuitting = true
}

export function updateRuntimeSettings(settings: AppSettings): void {
  currentSettings = settings
  setMainLanguage(settings.language)
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setBackgroundColor(getWindowBackgroundColor(settings.theme))
  }
}

export function showAndFocusMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore()
  }
  if (!mainWindow.isVisible()) {
    mainWindow.show()
  }
  mainWindow.focus()
}

export function hideMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return
  }
  mainWindow.hide()
}

export function toggleMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return
  }
  if (mainWindow.isVisible() && mainWindow.isFocused()) {
    mainWindow.hide()
    return
  }
  showAndFocusMainWindow()
}

export function toggleMaximizeMainWindow(): boolean {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return false
  }
  if (!isWindowExpanded) {
    restoreBounds = mainWindow.getBounds()
    const display = screen.getDisplayMatching(restoreBounds)
    mainWindow.setBounds(display.workArea)
    isWindowExpanded = true
    return true
  }

  if (restoreBounds) {
    mainWindow.setBounds(restoreBounds)
  } else {
    const primaryDisplay = screen.getPrimaryDisplay()
    const { x: workX, y: workY, width: workWidth, height: workHeight } = primaryDisplay.workArea
    const width = Math.min(1280, Math.max(860, Math.round(workWidth * 0.84)))
    const height = Math.min(800, Math.max(580, Math.round(workHeight * 0.84)))
    mainWindow.setBounds({
      x: workX + Math.round((workWidth - width) / 2),
      y: workY + Math.round((workHeight - height) / 2),
      width,
      height
    })
  }
  isWindowExpanded = false
  return false
}

export function createMainWindow(settings: AppSettings): BrowserWindow {
  currentSettings = settings
  setMainLanguage(settings.language)
  isWindowExpanded = false
  restoreBounds = null
  const primaryDisplay = screen.getPrimaryDisplay()
  const { width: workWidth, height: workHeight } = primaryDisplay.workAreaSize
  const width = Math.min(1280, Math.max(860, Math.round(workWidth * 0.84)))
  const height = Math.min(800, Math.max(580, Math.round(workHeight * 0.84)))

  mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: 860,
    minHeight: 580,
    frame: false,
    transparent: false,
    resizable: true,
    maximizable: true,
    backgroundColor: getWindowBackgroundColor(settings.theme),
    center: true,
    show: false,
    icon: loadAppIcon(),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true
    }
  })

  mainWindow.once('ready-to-show', () => {
    showAndFocusMainWindow()
  })

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault()
      mainWindow?.hide()
    }
  })

  mainWindow.on('blur', () => {
    if (!currentSettings?.hideOnBlur || !mainWindow || mainWindow.isDestroyed()) {
      return
    }
    if (!mainWindow.webContents.isDevToolsFocused()) {
      mainWindow.hide()
    }
  })

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

function buildTrayMenu(): Menu {
  return Menu.buildFromTemplate([
    {
      label: tm('tray.open'),
      click: () => {
        showAndFocusMainWindow()
      }
    },
    {
      label: tm('tray.autoStart'),
      type: 'checkbox',
      checked: currentSettings?.autoStart ?? false,
      click: (menuItem) => {
        applyAutoStart(menuItem.checked)
        if (currentSettings) {
          currentSettings = { ...currentSettings, autoStart: menuItem.checked }
        }
      }
    },
    {
      label: tm('tray.checkUpdate'),
      click: () => {
        showAndFocusMainWindow()
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send(IPC_CHANNELS.UPDATE_OPEN_SETTINGS)
        }
      }
    },
    { type: 'separator' },
    {
      label: tm('tray.quit'),
      click: () => {
        isQuitting = true
        app.quit()
      }
    }
  ])
}

export function createTray(): Tray {
  if (tray) {
    tray.destroy()
  }
  const trayIcon = loadAppIcon().resize({ width: 32, height: 32, quality: 'best' })
  tray = new Tray(trayIcon)
  tray.setToolTip('DockX')
  tray.setContextMenu(buildTrayMenu())
  tray.on('click', () => {
    toggleMainWindow()
  })
  return tray
}

export function refreshTrayMenu(): void {
  if (tray) {
    tray.setContextMenu(buildTrayMenu())
  }
}

export function applyGlobalShortcut(shortcut: string): { ok: boolean; error?: string } {
  const trimmed = shortcut.trim()
  if (currentShortcut) {
    try {
      globalShortcut.unregister(currentShortcut)
    } catch {
      // 忽略注销失败
    }
    currentShortcut = ''
  }

  if (!trimmed) {
    return { ok: true }
  }

  try {
    const registered = globalShortcut.register(trimmed, () => {
      toggleMainWindow()
    })
    if (!registered) {
      return {
        ok: false,
        error: tm('mainErrors.shortcutOccupied', { shortcut: trimmed })
      }
    }
    currentShortcut = trimmed
    return { ok: true }
  } catch (error) {
    return {
      ok: false,
      error: tm('mainErrors.shortcutInvalid', {
        shortcut: trimmed,
        message: (error as Error).message
      })
    }
  }
}

export function applyAutoStart(enabled: boolean): void {
  try {
    if (app.isPackaged) {
      app.setLoginItemSettings({
        openAtLogin: enabled
      })
    } else {
      app.setLoginItemSettings({
        openAtLogin: enabled,
        path: process.execPath,
        args: [path.resolve(process.argv[1] || '.')]
      })
    }
  } catch {
    // 开发环境或无权限时避免崩溃
  }
}
