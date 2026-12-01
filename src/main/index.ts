import { app, BrowserWindow, globalShortcut } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc'
import { registerIpcHandlers } from './ipc/registerIpc'
import { setMainLanguage } from './services/i18n'
import { loadWorkbenchData } from './services/storage'
import { initAutoUpdater, scheduleStartupUpdateCheck } from './services/updateService'
import {
  applyAutoStart,
  applyGlobalShortcut,
  createMainWindow,
  createTray,
  getMainWindow,
  markAppQuitting,
  showAndFocusMainWindow
} from './services/windowManager'

const CHROME_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36'

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('web-contents-created', (_event, contents) => {
    if (contents.getType() !== 'webview') {
      return
    }

    contents.setUserAgent(CHROME_USER_AGENT)

    contents.setWindowOpenHandler(({ url }) => {
      try {
        const parsed = new URL(url)
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          const win = getMainWindow()
          if (win && !win.isDestroyed()) {
            win.webContents.send(IPC_CHANNELS.BROWSER_NEW_TAB, parsed.toString())
          }
        }
      } catch {
        // 忽略非法 URL
      }
      return { action: 'deny' }
    })

    contents.on('will-navigate', (event, url) => {
      try {
        const parsed = new URL(url)
        if (
          parsed.protocol !== 'http:' &&
          parsed.protocol !== 'https:' &&
          parsed.protocol !== 'about:'
        ) {
          event.preventDefault()
        }
      } catch {
        event.preventDefault()
      }
    })
  })
  app.on('second-instance', () => {
    showAndFocusMainWindow()
  })

  app.whenReady().then(async () => {
    app.setAppUserModelId('com.local.workbench')
    const data = await loadWorkbenchData()
    setMainLanguage(data.settings.language)

    registerIpcHandlers()
    initAutoUpdater()
    createMainWindow(data.settings)
    createTray()
    scheduleStartupUpdateCheck()

    const shortcutRes = applyGlobalShortcut(data.settings.globalShortcut)
    if (!shortcutRes.ok && shortcutRes.error) {
      console.warn(shortcutRes.error)
    }
    if (data.settings.autoStart) {
      applyAutoStart(true)
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow(data.settings)
      } else {
        showAndFocusMainWindow()
      }
    })
  })

  app.on('before-quit', () => {
    markAppQuitting()
  })

  app.on('will-quit', () => {
    globalShortcut.unregisterAll()
  })

  app.on('window-all-closed', () => {
    // Windows 下托盘常驻，不主动退出进程
  })
}
