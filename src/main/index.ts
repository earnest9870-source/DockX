import { app, BrowserWindow, globalShortcut } from 'electron'
import { registerIpcHandlers } from './ipc/registerIpc'
import { loadWorkbenchData } from './services/storage'
import {
  applyAutoStart,
  applyGlobalShortcut,
  createMainWindow,
  createTray,
  markAppQuitting,
  showAndFocusMainWindow
} from './services/windowManager'

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showAndFocusMainWindow()
  })

  app.whenReady().then(async () => {
    app.setAppUserModelId('com.local.workbench')
    const data = await loadWorkbenchData()

    registerIpcHandlers()
    createMainWindow(data.settings)
    createTray()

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
