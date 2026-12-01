import { app } from 'electron'
import { autoUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater'
import { IPC_CHANNELS } from '@shared/ipc'
import type { UpdateSource, UpdateState } from '@shared/types'
import { tm } from './i18n'
import { getMainWindow, markAppQuitting } from './windowManager'

const ALIYUN_UPDATE_URL = 'https://dockx.qymblog.top/releases/'
const ALIYUN_VERSION_JSON_URL = 'https://dockx.qymblog.top/releases/version.json'
const GITHUB_OWNER = 'earnest9870-source'
const GITHUB_REPO = 'DockX'
const GITHUB_RELEASE_URL = 'https://github.com/earnest9870-source/DockX/releases/latest'
const GITEE_RELEASE_URL = 'https://gitee.com/qym-studio/DockX/releases'
const GITHUB_API_LATEST_URL = 'https://api.github.com/repos/earnest9870-source/DockX/releases/latest'
const GITEE_VERSION_JSON_URL = 'https://gitee.com/qym-studio/DockX/raw/main/version.json'

const ALIYUN_CHECK_TIMEOUT_MS = 10000
const NATIVE_CHECK_TIMEOUT_MS = 14000
const FALLBACK_HTTP_TIMEOUT_MS = 9000
const PROGRESS_THROTTLE_MS = 150

const isPortable = Boolean(
  process.env.PORTABLE_EXECUTABLE_DIR || process.env.PORTABLE_EXECUTABLE_FILE
)
const isPackaged = app.isPackaged
const supportsNativeUpdater = isPackaged && !isPortable

type NativeUpdateChannel = 'aliyun-updater' | 'github-updater'

let initialized = false
let startupCheckScheduled = false
let checkSessionId = 0
let activeUpdaterSessionId: number | null = null
let activeNativeChannel: NativeUpdateChannel = 'aliyun-updater'
let downloadSessionSeq = 0
let activeDownloadSessionId: number | null = null
let downloadFallbackAttempted = false
let isSwitchingDownloadSource = false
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

interface VersionJsonPayload {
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

function configureNativeFeed(channel: NativeUpdateChannel): void {
  activeNativeChannel = channel
  if (channel === 'aliyun-updater') {
    autoUpdater.setFeedURL({
      provider: 'generic',
      url: ALIYUN_UPDATE_URL
    })
    return
  }
  autoUpdater.setFeedURL({
    provider: 'github',
    owner: GITHUB_OWNER,
    repo: GITHUB_REPO,
    releaseType: 'release'
  })
}

async function fetchAliyunReleaseNotes(
  expectedVersion: string
): Promise<{ releaseNotes?: string; releaseDate?: string }> {
  try {
    const data = await fetchJsonWithTimeout<VersionJsonPayload>(
      `${ALIYUN_VERSION_JSON_URL}?t=${Date.now()}`,
      undefined,
      5000
    )
    const remoteVersion = typeof data.version === 'string' ? data.version.trim() : ''
    if (!remoteVersion || compareSemver(remoteVersion, expectedVersion) !== 0) {
      return {}
    }
    return {
      releaseNotes:
        typeof data.releaseNotes === 'string' ? data.releaseNotes.trim() || undefined : undefined,
      releaseDate:
        typeof data.releaseDate === 'string' ? data.releaseDate.trim() || undefined : undefined
    }
  } catch {
    return {}
  }
}

async function checkViaFallbackEndpoints(): Promise<RemoteReleaseMeta> {
  const errors: string[] = []

  const versionEndpoints: Array<{
    label: string
    url: string
    source: UpdateSource
    missingVersionKey: 'mainErrors.aliyunVersionMissing' | 'mainErrors.giteeVersionMissing'
  }> = [
    {
      label: 'Aliyun',
      url: ALIYUN_VERSION_JSON_URL,
      source: 'aliyun-fallback',
      missingVersionKey: 'mainErrors.aliyunVersionMissing'
    },
    {
      label: 'Gitee',
      url: GITEE_VERSION_JSON_URL,
      source: 'gitee-fallback',
      missingVersionKey: 'mainErrors.giteeVersionMissing'
    }
  ]

  for (const endpoint of versionEndpoints) {
    try {
      const payload = await fetchJsonWithTimeout<VersionJsonPayload>(`${endpoint.url}?t=${Date.now()}`)
      const rawVersion = typeof payload.version === 'string' ? payload.version.trim() : ''
      if (rawVersion) {
        return {
          version: rawVersion.replace(/^v/i, ''),
          releaseNotes:
            typeof payload.releaseNotes === 'string' ? payload.releaseNotes.trim() : undefined,
          releaseDate:
            typeof payload.releaseDate === 'string' ? payload.releaseDate.trim() : undefined,
          githubReleaseUrl: toSafeHttpUrl(payload.githubReleaseUrl, GITHUB_RELEASE_URL),
          giteeReleaseUrl: toSafeHttpUrl(payload.giteeReleaseUrl, GITEE_RELEASE_URL),
          source: endpoint.source
        }
      }
      errors.push(`${endpoint.label}(${tm(endpoint.missingVersionKey)})`)
    } catch (err) {
      errors.push(`${endpoint.label}(${err instanceof Error ? err.message : String(err)})`)
    }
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
    errors.push(`GitHub(${ghErr instanceof Error ? ghErr.message : String(ghErr)})`)
    throw new Error(errors.join(' / '))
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
  configureNativeFeed('aliyun-updater')

  autoUpdater.on('update-available', (info: UpdateInfo) => {
    if (isSwitchingDownloadSource || activeUpdaterSessionId !== checkSessionId) {
      return
    }
    const channel = activeNativeChannel
    const formattedNotes = formatReleaseNotes(info.releaseNotes)
    setState({
      status: 'available',
      latestVersion: info.version,
      releaseNotes: formattedNotes,
      releaseDate: info.releaseDate,
      source: channel,
      canAutoInstall: true,
      downloadPercent: undefined,
      transferredBytes: undefined,
      totalBytes: undefined,
      bytesPerSecond: undefined,
      errorCode: undefined,
      errorMessage: undefined,
      lastCheckedAt: Date.now()
    })

    if (channel === 'aliyun-updater' && !formattedNotes) {
      const expectedVersion = info.version
      void fetchAliyunReleaseNotes(expectedVersion).then((extra) => {
        if (
          (extra.releaseNotes || extra.releaseDate) &&
          state.latestVersion === expectedVersion &&
          state.source === 'aliyun-updater' &&
          (state.status === 'available' ||
            state.status === 'downloading' ||
            state.status === 'downloaded')
        ) {
          setState({
            releaseNotes: extra.releaseNotes || state.releaseNotes,
            releaseDate: extra.releaseDate || state.releaseDate
          })
        }
      })
    }
  })

  autoUpdater.on('update-not-available', () => {
    if (isSwitchingDownloadSource || activeUpdaterSessionId !== checkSessionId) {
      return
    }
    setState({
      status: 'not-available',
      latestVersion: state.currentVersion,
      releaseNotes: undefined,
      releaseDate: undefined,
      source: activeNativeChannel,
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
    if (activeDownloadSessionId === null) {
      return
    }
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
    activeDownloadSessionId = null
    isSwitchingDownloadSource = false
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
    if (!isSwitchingDownloadSource && state.status === 'downloading' && activeDownloadSessionId !== null) {
      void handleDownloadFailure(activeDownloadSessionId)
      return
    }
    // checking 阶段由 checkForUpdates 统一捕获并走兜底检测，且忽略过期会话的迟来事件
    if (state.status === 'checking' && activeUpdaterSessionId !== checkSessionId) {
      return
    }
  })
}

export function getUpdateState(): UpdateState {
  return { ...state }
}

async function runNativeCheckWithTimeout(
  sessionId: number,
  channel: NativeUpdateChannel
): Promise<boolean> {
  activeUpdaterSessionId = sessionId
  configureNativeFeed(channel)
  const timeoutMs =
    channel === 'aliyun-updater' ? ALIYUN_CHECK_TIMEOUT_MS : NATIVE_CHECK_TIMEOUT_MS
  const timeoutKey =
    channel === 'aliyun-updater' ? 'mainErrors.aliyunCheckTimeout' : 'mainErrors.githubCheckTimeout'

  let timer: ReturnType<typeof setTimeout> | null = null
  try {
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(tm(timeoutKey)))
      }, timeoutMs)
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
    const nativeChannels: NativeUpdateChannel[] = ['aliyun-updater', 'github-updater']
    for (const channel of nativeChannels) {
      try {
        const handledByNative = await runNativeCheckWithTimeout(sessionId, channel)
        if (handledByNative) {
          return getUpdateState()
        }
      } catch {
        activeUpdaterSessionId = null
        // 当前原生通道失败或超时时，自动尝试下一个通道
      }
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

function markDownloadFailed(sessionId: number): void {
  if (activeDownloadSessionId !== sessionId) {
    return
  }
  activeDownloadSessionId = null
  isSwitchingDownloadSource = false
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

async function handleDownloadFailure(sessionId: number): Promise<void> {
  if (activeDownloadSessionId !== sessionId || isSwitchingDownloadSource) {
    return
  }
  if (downloadFallbackAttempted) {
    markDownloadFailed(sessionId)
    return
  }

  downloadFallbackAttempted = true
  isSwitchingDownloadSource = true
  const fallbackChannel: NativeUpdateChannel =
    activeNativeChannel === 'aliyun-updater' ? 'github-updater' : 'aliyun-updater'
  const timeoutMs =
    fallbackChannel === 'aliyun-updater' ? ALIYUN_CHECK_TIMEOUT_MS : NATIVE_CHECK_TIMEOUT_MS
  const timeoutKey =
    fallbackChannel === 'aliyun-updater'
      ? 'mainErrors.aliyunCheckTimeout'
      : 'mainErrors.githubCheckTimeout'

  let timer: ReturnType<typeof setTimeout> | null = null
  try {
    configureNativeFeed(fallbackChannel)
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(tm(timeoutKey)))
      }, timeoutMs)
    })
    const checkResult = await Promise.race([autoUpdater.checkForUpdates(), timeoutPromise])
    if (activeDownloadSessionId !== sessionId) {
      return
    }
    const remoteVersion = checkResult?.updateInfo?.version
    if (!remoteVersion || compareSemver(remoteVersion, state.currentVersion) <= 0) {
      throw new Error('Fallback channel has no newer version')
    }

    isSwitchingDownloadSource = false
    setState({
      source: fallbackChannel,
      downloadPercent: 0,
      transferredBytes: 0,
      totalBytes: undefined,
      bytesPerSecond: 0
    })
    await autoUpdater.downloadUpdate()
  } catch {
    markDownloadFailed(sessionId)
  } finally {
    if (timer) {
      clearTimeout(timer)
    }
    if (activeDownloadSessionId !== sessionId) {
      isSwitchingDownloadSource = false
    }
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

  const sessionId = ++downloadSessionSeq
  activeDownloadSessionId = sessionId
  downloadFallbackAttempted = false
  isSwitchingDownloadSource = false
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
    void handleDownloadFailure(sessionId)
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
