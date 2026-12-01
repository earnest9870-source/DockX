import { execFile, spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const GITEE_MAX_FILE_BYTES = 100 * 1024 * 1024
const CURL_BIN = process.platform === 'win32' ? 'curl.exe' : 'curl'

function parseArgs(argv) {
  const options = {
    dryRun: false,
    only: 'all',
    skipTag: false,
    skipVersionSync: false,
    force: false,
    title: ''
  }

  for (const arg of argv) {
    if (arg === '--dry-run') {
      options.dryRun = true
    } else if (arg === '--skip-tag') {
      options.skipTag = true
    } else if (arg === '--skip-version-sync') {
      options.skipVersionSync = true
    } else if (arg === '--force') {
      options.force = true
    } else if (arg.startsWith('--only=')) {
      const target = arg.slice('--only='.length).trim().toLowerCase()
      if (
        target !== 'github' &&
        target !== 'gitee' &&
        target !== 'aliyun' &&
        target !== 'all'
      ) {
        throw new Error(`无效的 --only 参数：${target}，仅支持 github | gitee | aliyun | all`)
      }
      options.only = target
    } else if (arg.startsWith('--title=')) {
      options.title = arg.slice('--title='.length).trim()
    } else if (arg === '--help' || arg === '-h') {
      printHelp()
      process.exit(0)
    } else {
      throw new Error(`未知参数：${arg}（使用 --help 查看帮助）`)
    }
  }
  return options
}

function printHelp() {
  console.log(`
DockX 多平台一键发布脚本 (GitHub + Gitee + 阿里云 ECS)

用法：
  npm run release                 # 完整发布到 GitHub、Gitee 与阿里云（已配置时）
  npm run release:dry             # 预检版本、产物、Token 与网络，不执行修改和上传
  npm run release:github          # 仅发布/补发到 GitHub
  npm run release:gitee           # 仅发布/补发到 Gitee
  npm run release:aliyun          # 仅上传/补发到阿里云 ECS

常用参数：
  --dry-run                       仅检查环境与产物，不提交、不打标、不上传
  --only=github|gitee|aliyun      只发布到指定平台
  --skip-tag                      跳过自动提交 version.json 与推送 Git Tag
  --skip-version-sync             不自动更新 version.json
  --force                         强制删除并重新上传远端同名附件
  --title="自定义标题"            覆盖默认发布标题 "DockX v<version> 正式版"
`)
}

function loadEnvReleaseFile(filePath) {
  const envMap = {}
  if (!fs.existsSync(filePath)) {
    return envMap
  }
  const content = fs.readFileSync(filePath, 'utf-8')
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) {
      continue
    }
    const eqIndex = line.indexOf('=')
    if (eqIndex <= 0) {
      continue
    }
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
    githubProxy: readVal('GITHUB_PROXY'),
    aliyunSshHost: readVal('ALIYUN_SSH_HOST'),
    aliyunSshPort: readVal('ALIYUN_SSH_PORT', '22'),
    aliyunSshUser: readVal('ALIYUN_SSH_USER'),
    aliyunRemoteDir: readVal('ALIYUN_REMOTE_DIR'),
    aliyunPublicUrl: readVal('ALIYUN_PUBLIC_URL'),
    aliyunSshKey: readVal('ALIYUN_SSH_KEY')
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function getLocalToday() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function extractSummaryLine(notes) {
  for (const rawLine of notes.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) {
      continue
    }
    return line.replace(/^[-*]\s*/, '').trim()
  }
  return ''
}

function readReleaseMetadata(options) {
  const pkgPath = path.join(ROOT_DIR, 'package.json')
  if (!fs.existsSync(pkgPath)) {
    throw new Error('找不到 package.json')
  }
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'))
  const version = String(pkg.version || '').trim()
  if (!version) {
    throw new Error('package.json 中缺少有效的 version 字段')
  }

  const versionJsonPath = path.join(ROOT_DIR, 'version.json')
  let versionJson = {}
  if (fs.existsSync(versionJsonPath)) {
    versionJson = JSON.parse(fs.readFileSync(versionJsonPath, 'utf-8'))
  }

  const notesPath = path.join(ROOT_DIR, 'RELEASE_NOTES.md')
  let releaseNotes = ''
  if (fs.existsSync(notesPath)) {
    releaseNotes = fs.readFileSync(notesPath, 'utf-8').trim()
  }
  if (!releaseNotes) {
    releaseNotes = String(versionJson.releaseNotes || `DockX v${version} 正式版发布`).trim()
  }

  const tag = `v${version}`
  const title = options.title || `DockX ${tag} 正式版`

  const distDir = path.join(ROOT_DIR, 'dist')
  const requiredNames = [
    `DockX Setup ${version}.exe`,
    `DockX ${version}.exe`,
    `DockX Setup ${version}.exe.blockmap`,
    'latest.yml'
  ]

  const assets = requiredNames.map((name) => {
    const fullPath = path.join(distDir, name)
    if (!fs.existsSync(fullPath)) {
      throw new Error(
        `缺少构建产物：dist/${name}\n请先运行 npm run pack:win 完成本地打包后再发布`
      )
    }
    const stat = fs.statSync(fullPath)
    if (!stat.isFile() || stat.size === 0) {
      throw new Error(`构建产物异常或为空文件：dist/${name}`)
    }
    return {
      name,
      filePath: fullPath,
      size: stat.size
    }
  })

  return {
    version,
    tag,
    title,
    releaseNotes,
    versionJsonPath,
    versionJson,
    assets
  }
}

async function runGit(args) {
  const { stdout } = await execFileAsync('git', args, {
    cwd: ROOT_DIR,
    windowsHide: true,
    encoding: 'utf-8'
  })
  return stdout.trim()
}

async function getCurrentBranch() {
  try {
    const branch = await runGit(['rev-parse', '--abbrev-ref', 'HEAD'])
    return branch && branch !== 'HEAD' ? branch : 'main'
  } catch {
    return 'main'
  }
}

async function getGitRemotes() {
  try {
    const out = await runGit(['remote'])
    return new Set(out.split(/\r?\n/).map((line) => line.trim()).filter(Boolean))
  } catch {
    return new Set()
  }
}

async function syncVersionJsonAndTag(meta, options, enableGithub, enableGitee) {
  const branch = await getCurrentBranch()
  const remotes = await getGitRemotes()

  if (!options.skipVersionSync) {
    const summaryLine = extractSummaryLine(meta.releaseNotes)
    const nextVersionJson = {
      ...meta.versionJson,
      version: meta.version,
      releaseDate: getLocalToday(),
      releaseNotes: summaryLine ? `DockX ${meta.tag}：${summaryLine}` : `DockX ${meta.tag} 正式版发布`,
      githubReleaseUrl:
        meta.versionJson.githubReleaseUrl ||
        'https://github.com/earnest9870-source/DockX/releases/latest',
      giteeReleaseUrl:
        meta.versionJson.giteeReleaseUrl || 'https://gitee.com/qym-studio/DockX/releases'
    }
    const serialized = `${JSON.stringify(nextVersionJson, null, 2)}\n`
    const prevSerialized = fs.existsSync(meta.versionJsonPath)
      ? fs.readFileSync(meta.versionJsonPath, 'utf-8')
      : ''

    if (serialized !== prevSerialized) {
      if (options.dryRun) {
        console.log(`[dry-run] 检测到 version.json 需同步更新为 ${meta.version}`)
      } else {
        fs.writeFileSync(meta.versionJsonPath, serialized, 'utf-8')
        await runGit(['add', 'version.json'])
        const diffCheck = await runGit(['diff', '--cached', '--name-only', '--', 'version.json'])
        if (diffCheck) {
          await runGit([
            'commit',
            '-m',
            `chore(release): update version.json to ${meta.tag}`,
            '--only',
            'version.json'
          ])
          console.log(`已自动同步并提交 version.json (${meta.tag})`)
          if (enableGitee && remotes.has('origin')) {
            await runGit(['push', 'origin', branch])
          }
          if (enableGithub && remotes.has('github')) {
            await runGit(['push', 'github', branch])
          }
        }
      }
    }
  }

  if (!options.skipTag) {
    const existingTag = await runGit(['tag', '-l', meta.tag])
    if (options.dryRun) {
      console.log(
        `[dry-run] Git 标签 ${meta.tag}${existingTag ? ' 已存在，将推送至远端' : ' 将创建并推送至远端'}`
      )
    } else {
      if (!existingTag) {
        await runGit(['tag', meta.tag])
        console.log(`已创建本地 Git 标签：${meta.tag}`)
      }
      if (enableGitee && remotes.has('origin')) {
        await runGit(['push', 'origin', meta.tag])
        console.log(`已推送标签 ${meta.tag} 到 origin (Gitee)`)
      }
      if (enableGithub && remotes.has('github')) {
        await runGit(['push', 'github', meta.tag])
        console.log(`已推送标签 ${meta.tag} 到 github (GitHub)`)
      }
    }
  }

  return branch
}

function createTempFilePath(prefix, ext = '.tmp') {
  return path.join(os.tmpdir(), `dockx-release-${prefix}-${crypto.randomUUID()}${ext}`)
}

function safeUnlink(filePath) {
  if (!filePath) return
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath)
    }
  } catch {
    // 忽略临时文件清理失败
  }
}

async function runCurlRequest({
  method = 'GET',
  url,
  headers = {},
  jsonBody,
  binaryFilePath,
  formFields,
  proxy,
  showProgress = false
}) {
  const responseFile = createTempFilePath('resp', '.txt')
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
  } else if (binaryFilePath) {
    args.push('-H', 'Content-Type: application/octet-stream', '--data-binary', `@${binaryFilePath}`)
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
    // 移除 --silent，保留进度条输出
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

    const rawBody = fs.existsSync(responseFile) ? fs.readFileSync(responseFile, 'utf-8') : ''
    const statusCode = Number.parseInt(result.stdout.slice(-3), 10) || 0

    if (result.code !== 0 && statusCode === 0) {
      throw new Error(result.stderr || `curl 退出码 ${result.code}`)
    }

    let parsed = null
    if (rawBody.trim()) {
      try {
        parsed = JSON.parse(rawBody)
      } catch {
        parsed = rawBody
      }
    }

    return { statusCode, data: parsed, rawBody }
  } finally {
    safeUnlink(responseFile)
    safeUnlink(bodyFile)
  }
}

function toGithubAssetName(name) {
  return name.replace(/\s+/g, '-')
}

function normalizeGithubAssetKey(name) {
  return name.replace(/[\s.-]+/g, '-').toLowerCase()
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

async function publishToGithub(meta, config, options) {
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${config.githubToken}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'DockX-Release-Script'
  }
  const baseUrl = `https://api.github.com/repos/${config.githubOwner}/${config.githubRepo}`

  console.log(`\n[GitHub] 正在检查 Release ${meta.tag} ...`)
  const checkRes = await runCurlRequest({
    method: 'GET',
    url: `${baseUrl}/releases/tags/${encodeURIComponent(meta.tag)}`,
    headers,
    proxy: config.githubProxy
  })

  let release
  if (checkRes.statusCode === 200 && checkRes.data && typeof checkRes.data === 'object') {
    console.log(`[GitHub] 已存在 ${meta.tag}，正在更新标题与发布说明...`)
    const patchRes = await runCurlRequest({
      method: 'PATCH',
      url: `${baseUrl}/releases/${checkRes.data.id}`,
      headers,
      jsonBody: {
        name: meta.title,
        body: meta.releaseNotes,
        draft: false,
        prerelease: false
      },
      proxy: config.githubProxy
    })
    if (patchRes.statusCode < 200 || patchRes.statusCode >= 300) {
      throw new Error(formatApiError('[GitHub] 更新 Release 失败', patchRes.statusCode, patchRes.data))
    }
    release = patchRes.data
  } else if (checkRes.statusCode === 404) {
    console.log(`[GitHub] 正在创建 Release ${meta.tag} ...`)
    const createRes = await runCurlRequest({
      method: 'POST',
      url: `${baseUrl}/releases`,
      headers,
      jsonBody: {
        tag_name: meta.tag,
        name: meta.title,
        body: meta.releaseNotes,
        draft: false,
        prerelease: false
      },
      proxy: config.githubProxy
    })
    if (createRes.statusCode < 200 || createRes.statusCode >= 300) {
      throw new Error(formatApiError('[GitHub] 创建 Release 失败', createRes.statusCode, createRes.data))
    }
    release = createRes.data
  } else {
    throw new Error(formatApiError('[GitHub] 查询 Release 失败', checkRes.statusCode, checkRes.data))
  }

  const uploadBaseUrl = String(release.upload_url || '').replace(/\{[^}]*\}$/, '')
  if (!uploadBaseUrl) {
    throw new Error('[GitHub] 响应中缺少 upload_url')
  }

  const existingAssets = Array.isArray(release.assets) ? release.assets : []
  for (const asset of meta.assets) {
    const uploadName = toGithubAssetName(asset.name)
    const targetKey = normalizeGithubAssetKey(uploadName)
    const exactMatch = existingAssets.find(
      (item) => String(item.name || '').toLowerCase() === uploadName.toLowerCase()
    )
    const legacyMatches = existingAssets.filter(
      (item) =>
        normalizeGithubAssetKey(String(item.name || '')) === targetKey &&
        String(item.name || '').toLowerCase() !== uploadName.toLowerCase()
    )

    if (exactMatch && !options.force) {
      console.log(`[GitHub] 跳过已存在附件：${uploadName}`)
      continue
    }

    const assetsToDelete = options.force
      ? [...(exactMatch ? [exactMatch] : []), ...legacyMatches]
      : legacyMatches

    for (const staleAsset of assetsToDelete) {
      console.log(`[GitHub] 正在删除旧附件：${staleAsset.name}`)
      const delRes = await runCurlRequest({
        method: 'DELETE',
        url: `${baseUrl}/releases/assets/${staleAsset.id}`,
        headers,
        proxy: config.githubProxy
      })
      if (delRes.statusCode < 200 || delRes.statusCode >= 300) {
        throw new Error(formatApiError('[GitHub] 删除旧附件失败', delRes.statusCode, delRes.data))
      }
    }

    console.log(`[GitHub] 正在上传 ${uploadName} (${formatBytes(asset.size)}) ...`)
    const uploadRes = await runCurlRequest({
      method: 'POST',
      url: `${uploadBaseUrl}?name=${encodeURIComponent(uploadName)}`,
      headers,
      binaryFilePath: asset.filePath,
      proxy: config.githubProxy,
      showProgress: true
    })
    if (uploadRes.statusCode < 200 || uploadRes.statusCode >= 300) {
      throw new Error(
        formatApiError(`[GitHub] 上传 ${uploadName} 失败`, uploadRes.statusCode, uploadRes.data)
      )
    }
    console.log(`[GitHub] 上传完成：${uploadName}`)
  }

  return (
    release.html_url ||
    `https://github.com/${config.githubOwner}/${config.githubRepo}/releases/tag/${meta.tag}`
  )
}

async function publishToGitee(meta, config, options, branch) {
  const baseUrl = `https://gitee.com/api/v5/repos/${config.giteeOwner}/${config.giteeRepo}`
  const tokenQuery = `access_token=${encodeURIComponent(config.giteeToken)}`

  console.log(`\n[Gitee] 正在检查发行版 ${meta.tag} ...`)
  const checkRes = await runCurlRequest({
    method: 'GET',
    url: `${baseUrl}/releases/tags/${encodeURIComponent(meta.tag)}?${tokenQuery}`
  })

  let release
  const isExistingRelease =
    checkRes.statusCode === 200 &&
    checkRes.data &&
    typeof checkRes.data === 'object' &&
    Boolean(checkRes.data.id)

  if (isExistingRelease) {
    console.log(`[Gitee] 已存在 ${meta.tag}，正在更新标题与发布说明...`)
    const patchRes = await runCurlRequest({
      method: 'PATCH',
      url: `${baseUrl}/releases/${checkRes.data.id}`,
      jsonBody: {
        access_token: config.giteeToken,
        tag_name: meta.tag,
        name: meta.title,
        body: meta.releaseNotes,
        prerelease: false
      }
    })
    if (patchRes.statusCode < 200 || patchRes.statusCode >= 300) {
      throw new Error(formatApiError('[Gitee] 更新发行版失败', patchRes.statusCode, patchRes.data))
    }
    release = patchRes.data
  } else if (checkRes.statusCode === 404 || checkRes.statusCode === 200) {
    // Gitee 查询不存在的 tag 时可能返回 HTTP 200 + 空响应体或 null
    console.log(`[Gitee] 正在创建发行版 ${meta.tag} ...`)
    const createRes = await runCurlRequest({
      method: 'POST',
      url: `${baseUrl}/releases`,
      jsonBody: {
        access_token: config.giteeToken,
        tag_name: meta.tag,
        name: meta.title,
        body: meta.releaseNotes,
        prerelease: false,
        target_commitish: branch || 'main'
      }
    })
    if (createRes.statusCode < 200 || createRes.statusCode >= 300) {
      throw new Error(formatApiError('[Gitee] 创建发行版失败', createRes.statusCode, createRes.data))
    }
    release = createRes.data
  } else {
    throw new Error(formatApiError('[Gitee] 查询发行版失败', checkRes.statusCode, checkRes.data))
  }

  const releaseId = release.id
  if (!releaseId) {
    throw new Error('[Gitee] 响应中缺少发行版 id')
  }

  const listRes = await runCurlRequest({
    method: 'GET',
    url: `${baseUrl}/releases/${releaseId}/attach_files?${tokenQuery}`
  })
  const existingFiles = Array.isArray(listRes.data) ? listRes.data : []

  for (const asset of meta.assets) {
    const matched = existingFiles.find(
      (item) => String(item.name || '').toLowerCase() === asset.name.toLowerCase()
    )
    if (matched) {
      if (!options.force) {
        console.log(`[Gitee] 跳过已存在附件：${asset.name}`)
        continue
      }
      console.log(`[Gitee] 正在删除旧附件以覆盖上传：${matched.name}`)
      const delRes = await runCurlRequest({
        method: 'DELETE',
        url: `${baseUrl}/releases/${releaseId}/attach_files/${matched.id}?${tokenQuery}`
      })
      if (delRes.statusCode < 200 || delRes.statusCode >= 300) {
        throw new Error(formatApiError('[Gitee] 删除旧附件失败', delRes.statusCode, delRes.data))
      }
    }

    console.log(`[Gitee] 正在上传 ${asset.name} (${formatBytes(asset.size)}) ...`)
    const uploadRes = await runCurlRequest({
      method: 'POST',
      url: `${baseUrl}/releases/${releaseId}/attach_files`,
      formFields: [
        { type: 'text', name: 'access_token', value: config.giteeToken },
        { type: 'file', name: 'file', filePath: asset.filePath, fileName: asset.name }
      ],
      showProgress: true
    })
    if (uploadRes.statusCode < 200 || uploadRes.statusCode >= 300) {
      throw new Error(
        formatApiError(`[Gitee] 上传 ${asset.name} 失败`, uploadRes.statusCode, uploadRes.data)
      )
    }
    console.log(`[Gitee] 上传完成：${asset.name}`)
  }

  return `https://gitee.com/${config.giteeOwner}/${config.giteeRepo}/releases/tag/${meta.tag}`
}

function stageFileForUpload(srcPath, destPath) {
  try {
    fs.linkSync(srcPath, destPath)
  } catch {
    fs.copyFileSync(srcPath, destPath)
  }
}

async function runProcessCommand(command, args) {
  await new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: ROOT_DIR,
      windowsHide: false,
      stdio: 'inherit'
    })
    child.once('error', (err) => {
      reject(new Error(`执行命令 ${command} 失败：${err.message}`))
    })
    child.once('close', (code) => {
      if (code === 0) {
        resolve()
        return
      }
      reject(new Error(`命令 ${command} 退出异常（退出码 ${code ?? 'unknown'}）`))
    })
  })
}

async function publishToAliyun(meta, config) {
  const remoteDir = String(config.aliyunRemoteDir || '').trim().replace(/\/+$/, '')
  if (!remoteDir.startsWith('/') || /[\r\n\0]/.test(remoteDir)) {
    throw new Error(`ALIYUN_REMOTE_DIR 配置无效：${config.aliyunRemoteDir}`)
  }

  const portNum = Number.parseInt(String(config.aliyunSshPort || '22').trim(), 10)
  if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
    throw new Error(`ALIYUN_SSH_PORT 配置无效：${config.aliyunSshPort}`)
  }
  const port = String(portNum)

  const targetHost = `${config.aliyunSshUser}@${config.aliyunSshHost}`
  const scpArgs = ['-P', port, '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ConnectTimeout=15']
  if (config.aliyunSshKey) {
    scpArgs.push('-i', config.aliyunSshKey)
  }

  const stageDir = path.join(ROOT_DIR, 'dist', `.aliyun-stage-${crypto.randomUUID()}`)
  fs.mkdirSync(stageDir, { recursive: true })

  try {
    // 先放安装包与差分块，最后放清单文件（version.json / latest.yml），单次 scp 顺序上传
    const stagedFiles = []
    for (const asset of meta.assets) {
      if (asset.name === 'latest.yml') {
        continue
      }
      const remoteName = toGithubAssetName(asset.name)
      const stagedPath = path.join(stageDir, remoteName)
      stageFileForUpload(asset.filePath, stagedPath)
      stagedFiles.push({ stagedPath, remoteName, size: asset.size })
    }

    if (fs.existsSync(meta.versionJsonPath)) {
      const stat = fs.statSync(meta.versionJsonPath)
      if (stat.isFile() && stat.size > 0) {
        const stagedPath = path.join(stageDir, 'version.json')
        stageFileForUpload(meta.versionJsonPath, stagedPath)
        stagedFiles.push({ stagedPath, remoteName: 'version.json', size: stat.size })
      }
    }

    const latestYmlAsset = meta.assets.find((item) => item.name === 'latest.yml')
    if (latestYmlAsset) {
      const stagedPath = path.join(stageDir, 'latest.yml')
      stageFileForUpload(latestYmlAsset.filePath, stagedPath)
      stagedFiles.push({ stagedPath, remoteName: 'latest.yml', size: latestYmlAsset.size })
    }

    console.log(`\n[阿里云] 正在批量上传 ${stagedFiles.length} 个产物到 ${targetHost}:${remoteDir}/ ...`)
    for (const item of stagedFiles) {
      console.log(`  - ${item.remoteName} (${formatBytes(item.size)})`)
    }

    try {
      await runProcessCommand('scp', [
        ...scpArgs,
        ...stagedFiles.map((item) => item.stagedPath),
        `${targetHost}:${remoteDir}/`
      ])
    } catch (err) {
      const baseMsg = err instanceof Error ? err.message : String(err)
      throw new Error(
        `${baseMsg}（请确认服务器目录 ${remoteDir} 已提前创建且当前 SSH 用户有写入权限）`
      )
    }

    console.log('[阿里云] 所有更新产物上传完成')
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true })
  }

  const publicBase = String(config.aliyunPublicUrl || '').trim().replace(/\/+$/, '')
  return publicBase ? `${publicBase}/latest.yml` : `${remoteDir}/latest.yml`
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const config = getConfig()
  const hasAliyunConfig = Boolean(config.aliyunSshHost)
  const enableGithub = options.only === 'all' || options.only === 'github'
  const enableGitee = options.only === 'all' || options.only === 'gitee'
  const enableAliyun = options.only === 'aliyun' || (options.only === 'all' && hasAliyunConfig)

  const meta = readReleaseMetadata(options)

  console.log('========================================')
  console.log(`准备发布：${meta.title} (${meta.tag})`)
  console.log(
    `目标平台：${[enableGithub ? 'GitHub' : '', enableGitee ? 'Gitee' : '', enableAliyun ? '阿里云 ECS' : ''].filter(Boolean).join(' + ')}`
  )
  if (options.only === 'all' && !hasAliyunConfig) {
    console.log('提示：未配置 ALIYUN_SSH_HOST，本次跳过阿里云 ECS 上传')
  }
  console.log('发布产物：')
  for (const asset of meta.assets) {
    console.log(`  - ${asset.name} (${formatBytes(asset.size)})`)
  }
  console.log('========================================')

  if (enableGitee) {
    const oversized = meta.assets.filter((item) => item.size > GITEE_MAX_FILE_BYTES)
    if (oversized.length > 0) {
      throw new Error(
        `以下文件超过 Gitee 免费版 100MB 单文件限制：${oversized.map((a) => `${a.name} (${formatBytes(a.size)})`).join(', ')}`
      )
    }
  }

  const missingConfig = []
  if (enableGithub && !config.githubToken) missingConfig.push('GITHUB_TOKEN')
  if (enableGitee && !config.giteeToken) missingConfig.push('GITEE_TOKEN')
  if (enableAliyun && !config.aliyunSshHost) missingConfig.push('ALIYUN_SSH_HOST')
  if (enableAliyun && !config.aliyunSshUser) missingConfig.push('ALIYUN_SSH_USER')
  if (enableAliyun && !config.aliyunRemoteDir) missingConfig.push('ALIYUN_REMOTE_DIR')

  if (missingConfig.length > 0) {
    const tip = `缺少配置：${missingConfig.join(', ')}。请复制 .env.release.example 为 .env.release 并填入对应配置。`
    if (options.dryRun) {
      console.warn(`[dry-run 提示] ${tip}`)
    } else {
      throw new Error(tip)
    }
  }

  const branch = await syncVersionJsonAndTag(meta, options, enableGithub, enableGitee)

  if (options.dryRun) {
    console.log('\n[dry-run] 预检完成，未执行远端上传。')
    return
  }

  const results = {}
  const errors = []

  if (enableGithub) {
    try {
      results.github = await publishToGithub(meta, config, options)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error(`\n${msg}`)
      errors.push({ platform: 'github', message: msg })
    }
  }

  if (enableGitee) {
    try {
      results.gitee = await publishToGitee(meta, config, options, branch)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error(`\n${msg}`)
      errors.push({ platform: 'gitee', message: msg })
    }
  }

  if (enableAliyun) {
    try {
      results.aliyun = await publishToAliyun(meta, config)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error(`\n${msg}`)
      errors.push({ platform: 'aliyun', message: msg })
    }
  }

  console.log('\n================ 发布汇总 ================')
  if (results.github) {
    console.log(`GitHub 发布成功：${results.github}`)
  }
  if (results.gitee) {
    console.log(`Gitee  发布成功：${results.gitee}`)
  }
  if (results.aliyun) {
    console.log(`阿里云 发布成功：${results.aliyun}`)
  }
  if (errors.length > 0) {
    for (const item of errors) {
      console.error(`${item.platform.toUpperCase()} 发布失败，可单独补发：npm run release:${item.platform}`)
    }
    process.exitCode = 1
  }
}

main().catch((err) => {
  console.error(`\n发布中止：${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
})
