import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const CURL_BIN = process.platform === 'win32' ? 'curl.exe' : 'curl'
const GITEE_MAX_FILE_BYTES = 100 * 1024 * 1024

function parseArgs(argv) {
  const options = {
    tag: '',
    force: false
  }

  for (const arg of argv) {
    if (arg === '--force') {
      options.force = true
    } else if (arg.startsWith('--tag=')) {
      options.tag = arg.slice('--tag='.length).trim()
    } else if (arg === '--help' || arg === '-h') {
      console.log(`
将已有 GitHub Release（含附件）同步到 Gitee 发行版

用法：
  node scripts/sync-github-to-gitee.mjs [--tag=v1.1.0] [--force]
`)
      process.exit(0)
    } else {
      throw new Error(`未知参数：${arg}`)
    }
  }
  return options
}

function loadEnvReleaseFile(filePath) {
  const envMap = {}
  if (!fs.existsSync(filePath)) {
    return envMap
  }
  const content = fs.readFileSync(filePath, 'utf-8')
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIndex = line.indexOf('=')
    if (eqIndex <= 0) continue
    const key = line.slice(0, eqIndex).trim()
    let value = line.slice(eqIndex + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    envMap[key] = value
  }
  return envMap
}

function getConfig() {
  const fileEnv = loadEnvReleaseFile(path.join(ROOT_DIR, '.env.release'))
  const readVal = (key, fallback = '') => {
    const fromEnv = process.env[key]?.trim()
    if (fromEnv) return fromEnv
    const fromFile = fileEnv[key]?.trim()
    return fromFile || fallback
  }

  return {
    githubToken: readVal('GITHUB_TOKEN'),
    giteeToken: readVal('GITEE_TOKEN'),
    githubOwner: readVal('GITHUB_OWNER', 'earnest9870-source'),
    githubRepo: readVal('GITHUB_REPO', 'DockX'),
    giteeOwner: readVal('GITEE_OWNER', 'qym-studio'),
    giteeRepo: readVal('GITEE_REPO', 'DockX'),
    githubProxy: readVal('GITHUB_PROXY')
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function safeUnlink(filePath) {
  if (!filePath) return
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath)
    }
  } catch {
    // 忽略清理异常
  }
}

function safeRmDir(dirPath) {
  if (!dirPath) return
  try {
    if (fs.existsSync(dirPath)) {
      fs.rmSync(dirPath, { recursive: true, force: true })
    }
  } catch {
    // 忽略目录清理异常
  }
}

function createTempFilePath(prefix, ext = '.tmp') {
  return path.join(os.tmpdir(), `dockx-sync-${prefix}-${crypto.randomUUID()}${ext}`)
}

async function runCurlRequest({
  method = 'GET',
  url,
  headers = {},
  jsonBody,
  formFields,
  downloadToPath,
  proxy,
  showProgress = false
}) {
  const responseFile = downloadToPath || createTempFilePath('resp', '.txt')
  let bodyFile = ''
  const args = [
    '--silent',
    '--show-error',
    '--location',
    '--retry',
    '3',
    '--retry-delay',
    '3',
    '--connect-timeout',
    '20',
    '-X',
    method,
    '-o',
    responseFile,
    '-w',
    '%{http_code}'
  ]

  if (proxy) {
    args.push('--proxy', proxy)
  }

  for (const [k, v] of Object.entries(headers)) {
    args.push('-H', `${k}: ${v}`)
  }

  if (jsonBody !== undefined) {
    bodyFile = createTempFilePath('body', '.json')
    fs.writeFileSync(bodyFile, JSON.stringify(jsonBody), 'utf-8')
    args.push('-H', 'Content-Type: application/json', '--data-binary', `@${bodyFile}`)
  } else if (formFields) {
    for (const field of formFields) {
      if (field.type === 'file') {
        args.push('-F', `${field.name}=@"${field.filePath}";filename="${field.fileName}"`)
      } else {
        args.push('-F', `${field.name}=${field.value}`)
      }
    }
  }

  const useProgressBar = showProgress && !process.env.CI
  if (useProgressBar) {
    const silentIdx = args.indexOf('--silent')
    if (silentIdx !== -1) {
      args.splice(silentIdx, 1)
    }
    args.push('--progress-bar')
  }

  args.push(url)

  try {
    const result = await new Promise((resolve, reject) => {
      const child = spawn(CURL_BIN, args, {
        windowsHide: true,
        stdio: ['ignore', 'pipe', useProgressBar ? 'inherit' : 'pipe']
      })

      let stdout = ''
      let stderr = ''
      child.stdout.setEncoding('utf-8')
      child.stdout.on('data', (chunk) => {
        stdout += chunk
      })
      if (!useProgressBar && child.stderr) {
        child.stderr.setEncoding('utf-8')
        child.stderr.on('data', (chunk) => {
          stderr += chunk
        })
      }
      child.once('error', (err) => {
        reject(new Error(`调用 ${CURL_BIN} 失败：${err.message}`))
      })
      child.once('close', (code) => {
        resolve({ code, stdout: stdout.trim(), stderr: stderr.trim() })
      })
    })

    const statusCode = Number.parseInt(result.stdout.slice(-3), 10) || 0
    if (result.code !== 0 && statusCode === 0) {
      throw new Error(result.stderr || `curl 退出码 ${result.code}`)
    }

    if (downloadToPath) {
      return { statusCode, data: null }
    }

    const rawBody = fs.existsSync(responseFile) ? fs.readFileSync(responseFile, 'utf-8') : ''
    let parsed = null
    if (rawBody.trim()) {
      try {
        parsed = JSON.parse(rawBody)
      } catch {
        parsed = rawBody
      }
    }
    return { statusCode, data: parsed }
  } finally {
    if (!downloadToPath) {
      safeUnlink(responseFile)
    }
    safeUnlink(bodyFile)
  }
}

function formatApiError(prefix, statusCode, data) {
  let detail = ''
  if (data && typeof data === 'object') {
    detail = data.message || data.error || JSON.stringify(data)
  } else if (typeof data === 'string') {
    detail = data.slice(0, 300)
  }
  return `${prefix} (HTTP ${statusCode})${detail ? `：${detail}` : ''}`
}

async function fetchGithubRelease(config, tag) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'DockX-Sync-Script'
  }
  if (config.githubToken) {
    headers.Authorization = `Bearer ${config.githubToken}`
  }

  const baseUrl = `https://api.github.com/repos/${config.githubOwner}/${config.githubRepo}`
  const endpoint = tag
    ? `${baseUrl}/releases/tags/${encodeURIComponent(tag)}`
    : `${baseUrl}/releases/latest`

  console.log(`[GitHub] 正在读取 Release 信息：${tag || 'latest'} ...`)
  const res = await runCurlRequest({
    method: 'GET',
    url: endpoint,
    headers,
    proxy: config.githubProxy
  })

  if (res.statusCode < 200 || res.statusCode >= 300 || !res.data || typeof res.data !== 'object') {
    throw new Error(formatApiError('[GitHub] 获取 Release 失败', res.statusCode, res.data))
  }

  return res.data
}

function buildPreferredFileName(rawAssetName, tag) {
  // GitHub 会把上传文件名中的空格替换为 "."，还原 Windows 可读文件名以兼容 latest.yml 与用户习惯
  const version = tag.replace(/^v/, '')
  if (rawAssetName === `DockX.Setup.${version}.exe`) {
    return `DockX Setup ${version}.exe`
  }
  if (rawAssetName === `DockX.Setup.${version}.exe.blockmap`) {
    return `DockX Setup ${version}.exe.blockmap`
  }
  if (rawAssetName === `DockX.${version}.exe`) {
    return `DockX ${version}.exe`
  }
  return rawAssetName
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const config = getConfig()

  if (!config.giteeToken) {
    throw new Error('缺少 GITEE_TOKEN 环境变量或 .env.release 配置')
  }

  const ghRelease = await fetchGithubRelease(config, options.tag)
  const tag = String(ghRelease.tag_name || options.tag || '').trim()
  if (!tag) {
    throw new Error('GitHub Release 缺少 tag_name')
  }

  const title = String(ghRelease.name || `DockX ${tag} 正式版`).trim()
  const body = String(ghRelease.body || `DockX ${tag} 正式版发布`).trim()
  const ghAssets = Array.isArray(ghRelease.assets) ? ghRelease.assets : []

  if (ghAssets.length === 0) {
    throw new Error(`GitHub Release ${tag} 下没有任何附件可同步`)
  }

  const oversized = ghAssets.filter((item) => Number(item.size || 0) > GITEE_MAX_FILE_BYTES)
  if (oversized.length > 0) {
    throw new Error(
      `以下附件超过 Gitee 免费版 100MB 限制：${oversized.map((a) => `${a.name} (${formatBytes(a.size)})`).join(', ')}`
    )
  }

  const baseGiteeUrl = `https://gitee.com/api/v5/repos/${config.giteeOwner}/${config.giteeRepo}`
  const tokenQuery = `access_token=${encodeURIComponent(config.giteeToken)}`

  console.log(`[Gitee] 正在检查发行版 ${tag} ...`)
  const checkRes = await runCurlRequest({
    method: 'GET',
    url: `${baseGiteeUrl}/releases/tags/${encodeURIComponent(tag)}?${tokenQuery}`
  })

  let giteeRelease
  const isExisting =
    checkRes.statusCode === 200 &&
    checkRes.data &&
    typeof checkRes.data === 'object' &&
    Boolean(checkRes.data.id)

  if (isExisting) {
    console.log(`[Gitee] 已存在 ${tag}，正在更新标题与发布说明...`)
    const patchRes = await runCurlRequest({
      method: 'PATCH',
      url: `${baseGiteeUrl}/releases/${checkRes.data.id}`,
      jsonBody: {
        access_token: config.giteeToken,
        tag_name: tag,
        name: title,
        body,
        prerelease: Boolean(ghRelease.prerelease)
      }
    })
    if (patchRes.statusCode < 200 || patchRes.statusCode >= 300) {
      throw new Error(formatApiError('[Gitee] 更新发行版失败', patchRes.statusCode, patchRes.data))
    }
    giteeRelease = patchRes.data
  } else if (checkRes.statusCode === 404 || checkRes.statusCode === 200) {
    console.log(`[Gitee] 正在创建发行版 ${tag} ...`)
    const createRes = await runCurlRequest({
      method: 'POST',
      url: `${baseGiteeUrl}/releases`,
      jsonBody: {
        access_token: config.giteeToken,
        tag_name: tag,
        name: title,
        body,
        prerelease: Boolean(ghRelease.prerelease),
        target_commitish: String(ghRelease.target_commitish || 'main')
      }
    })
    if (createRes.statusCode < 200 || createRes.statusCode >= 300) {
      throw new Error(formatApiError('[Gitee] 创建发行版失败', createRes.statusCode, createRes.data))
    }
    giteeRelease = createRes.data
  } else {
    throw new Error(formatApiError('[Gitee] 查询发行版失败', checkRes.statusCode, checkRes.data))
  }

  const releaseId = giteeRelease.id
  if (!releaseId) {
    throw new Error('[Gitee] 响应中缺少发行版 id')
  }

  const listRes = await runCurlRequest({
    method: 'GET',
    url: `${baseGiteeUrl}/releases/${releaseId}/attach_files?${tokenQuery}`
  })
  const existingFiles = Array.isArray(listRes.data) ? listRes.data : []

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dockx-gh2gitee-'))
  try {
    const ghDownloadHeaders = {
      Accept: 'application/octet-stream',
      'User-Agent': 'DockX-Sync-Script'
    }
    if (config.githubToken) {
      ghDownloadHeaders.Authorization = `Bearer ${config.githubToken}`
    }

    for (const asset of ghAssets) {
      const targetName = buildPreferredFileName(String(asset.name || ''), tag)
      const matched = existingFiles.find((item) => {
        const existingName = String(item.name || '').toLowerCase()
        return (
          existingName === targetName.toLowerCase() ||
          existingName === String(asset.name || '').toLowerCase()
        )
      })

      if (matched) {
        if (!options.force) {
          console.log(`[Gitee] 跳过已存在附件：${targetName}`)
          continue
        }
        console.log(`[Gitee] 正在删除旧附件以覆盖：${matched.name}`)
        const delRes = await runCurlRequest({
          method: 'DELETE',
          url: `${baseGiteeUrl}/releases/${releaseId}/attach_files/${matched.id}?${tokenQuery}`
        })
        if (delRes.statusCode < 200 || delRes.statusCode >= 300) {
          throw new Error(formatApiError('[Gitee] 删除旧附件失败', delRes.statusCode, delRes.data))
        }
      }

      const localFile = path.join(workDir, targetName)
      console.log(
        `[GitHub -> 本地临时] 下载 ${asset.name} (${formatBytes(Number(asset.size || 0))}) ...`
      )
      const dlUrl = asset.url || asset.browser_download_url
      const dlRes = await runCurlRequest({
        method: 'GET',
        url: dlUrl,
        headers: ghDownloadHeaders,
        downloadToPath: localFile,
        proxy: config.githubProxy,
        showProgress: true
      })
      if (dlRes.statusCode < 200 || dlRes.statusCode >= 300 || !fs.existsSync(localFile)) {
        throw new Error(`[GitHub] 下载附件 ${asset.name} 失败 (HTTP ${dlRes.statusCode})`)
      }

      console.log(`[Gitee] 正在上传 ${targetName} (${formatBytes(fs.statSync(localFile).size)}) ...`)
      const upRes = await runCurlRequest({
        method: 'POST',
        url: `${baseGiteeUrl}/releases/${releaseId}/attach_files`,
        formFields: [
          { type: 'text', name: 'access_token', value: config.giteeToken },
          { type: 'file', name: 'file', filePath: localFile, fileName: targetName }
        ],
        showProgress: true
      })
      if (upRes.statusCode < 200 || upRes.statusCode >= 300) {
        throw new Error(formatApiError(`[Gitee] 上传 ${targetName} 失败`, upRes.statusCode, upRes.data))
      }
      console.log(`[Gitee] 上传完成：${targetName}`)
      safeUnlink(localFile)
    }
  } finally {
    safeRmDir(workDir)
  }

  console.log(
    `\n[Gitee] 同步完成：https://gitee.com/${config.giteeOwner}/${config.giteeRepo}/releases/tag/${tag}`
  )
}

main().catch((err) => {
  console.error(`\n同步失败：${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
})
