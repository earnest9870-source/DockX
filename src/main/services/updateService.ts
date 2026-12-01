import { app } from 'electron'
import { autoUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater'
import { IPC_CHANNELS } from '@shared/ipc'
import type { UpdateSource, UpdateState } from '@shared/types'
import { tm } from './i18n'
import { getMainWindow, markAppQuitting } from './windowManager'

const GITHUB_OWNER = 'earnest9870-source'
const GITHUB_REPO = 'DockX'
const GITHUB_RELEASE_URL = 'https://github.com/earnest9870-source/DockX/releases/latest'
const GITEE_RELEASE_URL = 'https://gitee.com/qym-studio/DockX/releases'
const GITHUB_API_LATEST_URL = 'https://api.github.com/repos/earnest9870-source/DockX/releases/latest'
const GITEE_VERSION_JSON_URL = 'https://gitee.com/qym-studio/DockX/raw/main/version.json'

const NATIVE_CHECK_TIMEOUT_MS = 14000
const FALLBACK_HTTP_TIMEOUT_MS = 9000
const PROGRESS_THROTTLE_MS = 150

const isPortable = Boolean(
  process.env.PORTABLE_EXECUTABLE_DIR || process.env.PORTABLE_EXECUTABLE_FILE
)
const isPackaged = app.isPackaged
const supportsNativeUpdater = isPackaged && !isPortable

let initialized = false
let startupCheckScheduled = false
let checkSessionId = 0
let activeUpdaterSessionId: number | null = null
let lastProgressBroadcastAt = 0

let state: UpdateState = {
  status: 'idle',
  currentVersion: app.getVersion(),
  canAutoInstall: false,
  isPortable,
  isPackaged,
  githubReleaseUrl: GITHUB_RELEASE_URL,
  giteeReleaseUrl: GITEE_RELEASE_URL
}

interface RemoteReleaseMeta {
  version: string
  releaseNotes?: string
  releaseDate?: string
  githubReleaseUrl: string
  giteeReleaseUrl: string
  source: UpdateSource
}

interface GiteeVersionPayload {
  version?: unknown
  releaseDate?: unknown
  releaseNotes?: unknown
  githubReleaseUrl?: unknown
  giteeReleaseUrl?: unknown
}

interface GitHubLatestReleasePayload {
  tag_name?: unknown
  body?: unknown
  published_at?: unknown
  html_url?: unknown
}

function broadcastState(): void {
  const win = getMainWindow()
  if (win && !win.isDestroyed()) {
    win.webContents.send(IPC_CHANNELS.UPDATE_STATUS_CHANGED, { ...state })
  }
}

function setState(patch: Partial<UpdateState>): UpdateState {
  state = { ...state, ...patch }
  broadcastState()
  return { ...state }
}

function normalizeVersionParts(raw: string): [number, number, number] {
  const cleaned = raw.trim().replace(/^v/i, '').split(/[-+]/)[0] || '0.0.0'
  const segments = cleaned.split('.').map((part) => {
    const parsed = Number.parseInt(part, 10)
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
  })
  return [segments[0] ?? 0, segments[1] ?? 0, segments[2] ?? 0]
}

function compareSemver(a: string, b: string): number {
  const partsA = normalizeVersionParts(a)
  const partsB = normalizeVersionParts(b)
  for (let i = 0; i < 3; i += 1) {
    if (partsA[i] > partsB[i]) return 1
    if (partsA[i] < partsB[i]) return -1
  }
  return 0
}

function stripHtmlToPlainText(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function formatReleaseNotes(notes: UpdateInfo['releaseNotes']): string {
  if (!notes) {
    return ''
  }
  if (typeof notes === 'string') {
    return stripHtmlToPlainText(notes)
  }
  if (Array.isArray(notes)) {
    return notes
      .map((entry) => {
        const text = typeof entry.note === 'string' ? stripHtmlToPlainText(entry.note) : ''
        if (!text) return ''
        return entry.version ? `v${entry.version}\n${text}` : text
      })
      .filter(Boolean)
      .join('\n\n')
      .trim()
  }
  return ''
}

function toSafeHttpUrl(candidate: unknown, fallback: string): string {
  if (typeof candidate !== 'string' || !candidate.trim()) {
    return fallback
  }
  try {
    const parsed = new URL(candidate.trim())
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString()
    }
  } catch {
    // 非法 URL 回退默认地址
  }
  return fallback
}

async function fetchJsonWithTimeout<T>(
  url: string,
  headers?: Record<string, string>,
  timeoutMs = FALLBACK_HTTP_TIMEOUT_MS
): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => {
    controller.abort()
  }, timeoutMs)
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Cache-Control': 'no-cache',
        ...headers
      },
      signal: controller.signal
    })
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }
    return (await response.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

async function checkViaFallbackEndpoints(): Promise<RemoteReleaseMeta> {
  let giteeError: unknown = null
  try {
    const giteeData = await fetchJsonWithTimeout<GiteeVersionPayload>(
      `${GITEE_VERSION_JSON_URL}?t=${Date.now()}`
    )
    const rawVersion = typeof giteeData.version === 'string' ? giteeData.version.trim() : ''
    if (rawVersion) {
      return {
        version: rawVersion.replace(/^v/i, ''),
        releaseNotes:
          typeof giteeData.releaseNotes === 'string' ? giteeData.releaseNotes.trim() : undefined,
        releaseDate:
          typeof giteeData.releaseDate === 'string' ? giteeData.releaseDate.trim() : undefined,
        githubReleaseUrl: toSafeHttpUrl(giteeData.githubReleaseUrl, GITHUB_RELEASE_URL),
        giteeReleaseUrl: toSafeHttpUrl(giteeData.giteeReleaseUrl, GITEE_RELEASE_URL),
        source: 'gitee-fallback'
      }
    }
    giteeError = new Error(tm('mainErrors.giteeVersionMissing'))
  } catch (err) {
    giteeError = err
  }

  try {
    const ghData = await fetchJsonWithTimeout<GitHubLatestReleasePayload>(GITHUB_API_LATEST_URL, {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'DockX-Updater'
    })
    const rawTag = typeof ghData.tag_name === 'string' ? ghData.tag_name.trim() : ''
    if (!rawTag) {
      throw new Error(tm('mainErrors.githubTagMissing'))
    }
    return {
      version: rawTag.replace(/^v/i, ''),
      releaseNotes:
        typeof ghData.body === 'string' ? stripHtmlToPlainText(ghData.body) : undefined,
      releaseDate:
        typeof ghData.published_at === 'string' ? ghData.published_at.trim() : undefined,
      githubReleaseUrl: toSafeHttpUrl(ghData.html_url, GITHUB_RELEASE_URL),
      giteeReleaseUrl: GITEE_RELEASE_URL,
      source: 'github-api'
    }
  } catch (ghErr) {
    const firstMsg = giteeError instanceof Error ? giteeError.message : String(giteeError)
    const secondMsg = ghErr instanceof Error ? ghErr.message : String(ghErr)
    throw new Error(`Gitee(${firstMsg}) / GitHub(${secondMsg})`)
  }
}

export function initAutoUpdater(): void {
  if (initialized) {
    return
  }
  initialized = true

  if (!supportsNativeUpdater) {
    return
  }

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.allowPrerelease = false
  autoUpdater.setFeedURL({
    provider: 'github',
    owner: GITHUB_OWNER,
    repo: GITHUB_REPO,
    releaseType: 'release'
  })

  autoUpdater.on('update-available', (info: UpdateInfo) => {
    if (activeUpdaterSessionId !== checkSessionId) {
      return
    }
    setState({
      status: 'available',
      latestVersion: info.version,
      releaseNotes: formatReleaseNotes(info.releaseNotes),
      releaseDate: info.releaseDate,
      source: 'github-updater',
      canAutoInstall: true,
      downloadPercent: undefined,
      transferredBytes: undefined,
      totalBytes: undefined,
      bytesPerSecond: undefined,
      errorCode: undefined,
      errorMessage: undefined,
      lastCheckedAt: Date.now()
    })
  })

  autoUpdater.on('update-not-available', () => {
    if (activeUpdaterSessionId !== checkSessionId) {
      return
    }
    setState({
      status: 'not-available',
      latestVersion: state.currentVersion,
      releaseNotes: undefined,
      releaseDate: undefined,
      source: 'github-updater',
      canAutoInstall: false,
      downloadPercent: undefined,
      transferredBytes: undefined,
      totalBytes: undefined,
      bytesPerSecond: undefined,
      errorCode: undefined,
      errorMessage: undefined,
      lastCheckedAt: Date.now()
    })
  })

  autoUpdater.on('download-progress', (progress: ProgressInfo) => {
    const now = Date.now()
    const percent = Math.min(100, Math.max(0, Math.round(progress.percent * 10) / 10))
    if (now - lastProgressBroadcastAt < PROGRESS_THROTTLE_MS && percent < 100) {
      return
    }
    lastProgressBroadcastAt = now
    setState({
      status: 'downloading',
      downloadPercent: percent,
      transferredBytes: progress.transferred,
      totalBytes: progress.total,
      bytesPerSecond: progress.bytesPerSecond,
      errorCode: undefined,
      errorMessage: undefined
    })
  })

  autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
    setState({
      status: 'downloaded',
      latestVersion: info.version,
      releaseNotes: formatReleaseNotes(info.releaseNotes) || state.releaseNotes,
      releaseDate: info.releaseDate || state.releaseDate,
      downloadPercent: 100,
      canAutoInstall: true,
      errorCode: undefined,
      errorMessage: undefined
    })
  })

  autoUpdater.on('error', () => {
    if (state.status === 'downloading') {
      setState({
        status: 'error',
        downloadPercent: undefined,
        transferredBytes: undefined,
        totalBytes: undefined,
        bytesPerSecond: undefined,
        errorCode: 'download_failed',
        errorMessage: tm('mainErrors.updateDownloadFailed')
      })
      return
    }
    // checking 阶段由 checkForUpdates 统一捕获并走双源兜底，且忽略过期会话的迟来事件
    if (state.status === 'checking' && activeUpdaterSessionId !== checkSessionId) {
      return
    }
  })
}

export function getUpdateState(): UpdateState {
  return { ...state }
}

async function runNativeCheckWithTimeout(sessionId: number): Promise<boolean> {
  activeUpdaterSessionId = sessionId
  let timer: ReturnType<typeof setTimeout> | null = null
  try {
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(tm('mainErrors.githubCheckTimeout')))
      }, NATIVE_CHECK_TIMEOUT_MS)
    })
    await Promise.race([autoUpdater.checkForUpdates(), timeoutPromise])
    return (
      activeUpdaterSessionId === sessionId &&
      (state.status === 'available' || state.status === 'not-available')
    )
  } finally {
    if (timer) {
      clearTimeout(timer)
    }
    if (activeUpdaterSessionId === sessionId) {
      activeUpdaterSessionId = null
    }
  }
}

export async function checkForUpdates(options?: { manual?: boolean }): Promise<UpdateState> {
  const manual = Boolean(options?.manual)
  if (state.status === 'checking' || state.status === 'downloading') {
    return getUpdateState()
  }

  initAutoUpdater()

  const sessionId = ++checkSessionId
  setState({
    status: 'checking',
    errorCode: undefined,
    errorMessage: undefined
  })

  if (supportsNativeUpdater) {
    try {
      const handledByNative = await runNativeCheckWithTimeout(sessionId)
      if (handledByNative) {
        return getUpdateState()
      }
    } catch {
      activeUpdaterSessionId = null
      // 原生 GitHub 更新检查失败或超时时，自动降级到双源兜底检测
    }
  }

  try {
    const remote = await checkViaFallbackEndpoints()
    const hasNewVersion = compareSemver(remote.version, state.currentVersion) > 0
    if (hasNewVersion) {
      return setState({
        status: 'available',
        latestVersion: remote.version,
        releaseNotes: remote.releaseNotes,
        releaseDate: remote.releaseDate,
        source: remote.source,
        canAutoInstall: false,
        githubReleaseUrl: remote.githubReleaseUrl,
        giteeReleaseUrl: remote.giteeReleaseUrl,
        downloadPercent: undefined,
        transferredBytes: undefined,
        totalBytes: undefined,
        bytesPerSecond: undefined,
        errorCode: undefined,
        errorMessage: undefined,
        lastCheckedAt: Date.now()
      })
    }

    return setState({
      status: 'not-available',
      latestVersion: state.currentVersion,
      releaseNotes: undefined,
      releaseDate: undefined,
      source: remote.source,
      canAutoInstall: false,
      githubReleaseUrl: remote.githubReleaseUrl,
      giteeReleaseUrl: remote.giteeReleaseUrl,
      downloadPercent: undefined,
      transferredBytes: undefined,
      totalBytes: undefined,
      bytesPerSecond: undefined,
      errorCode: undefined,
      errorMessage: undefined,
      lastCheckedAt: Date.now()
    })
  } catch {
    if (!manual) {
      return setState({
        status: 'idle',
        errorCode: undefined,
        errorMessage: undefined
      })
    }
    return setState({
      status: 'error',
      errorCode: 'check_failed',
      errorMessage: tm('mainErrors.updateCheckFailed'),
      lastCheckedAt: Date.now()
    })
  }
}

export async function downloadUpdate(): Promise<UpdateState> {
  if (!supportsNativeUpdater || !state.canAutoInstall) {
    throw new Error(tm('mainErrors.updateAutoUnsupported'))
  }
  if (state.status === 'downloading') {
    return getUpdateState()
  }
  if (state.status !== 'available') {
    throw new Error(tm('mainErrors.updateNoneAvailable'))
  }

  lastProgressBroadcastAt = 0
  setState({
    status: 'downloading',
    downloadPercent: 0,
    transferredBytes: 0,
    totalBytes: undefined,
    bytesPerSecond: 0,
    errorCode: undefined,
    errorMessage: undefined
  })

  void autoUpdater.downloadUpdate().catch(() => {
    if (state.status === 'downloading') {
      setState({
        status: 'error',
        downloadPercent: undefined,
        transferredBytes: undefined,
        totalBytes: undefined,
        bytesPerSecond: undefined,
        errorCode: 'download_failed',
        errorMessage: tm('mainErrors.updateDownloadFailed')
      })
    }
  })

  return getUpdateState()
}

export function installDownloadedUpdate(): boolean {
  if (!supportsNativeUpdater || state.status !== 'downloaded') {
    throw new Error(tm('mainErrors.updateNoneDownloaded'))
  }
  markAppQuitting()
  setImmediate(() => {
    autoUpdater.quitAndInstall(false, true)
  })
  return true
}

export function scheduleStartupUpdateCheck(): void {
  if (!app.isPackaged || startupCheckScheduled) {
    return
  }
  startupCheckScheduled = true
  setTimeout(() => {
    void checkForUpdates({ manual: false })
  }, 8000)
}
