import { app, dialog, shell, BrowserWindow } from 'electron'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import type {
  AppItem,
  LocalDirectoryEntry,
  LocalDirectoryListing,
  LocalDirectoryPreview,
  ResolvedFileInfo
} from '@shared/types'
import { getResolvedMainLanguage, tm } from './i18n'

function parseCommandArgs(rawArgs: string): string[] {
  const result: string[] = []
  let current = ''
  let quote: '"' | "'" | null = null

  for (let i = 0; i < rawArgs.length; i += 1) {
    const ch = rawArgs[i]
    if (quote) {
      if (ch === quote) {
        quote = null
      } else {
        current += ch
      }
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      continue
    }
    if (/\s/.test(ch)) {
      if (current.length > 0) {
        result.push(current)
        current = ''
      }
      continue
    }
    current += ch
  }

  if (current.length > 0) {
    result.push(current)
  }
  return result
}

const WINDOWS_ICON_PS_SCRIPT = `
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$rawInput = [Console]::In.ReadToEnd()
if ([string]::IsNullOrWhiteSpace($rawInput)) {
  Write-Output '{}'
  exit 0
}
Add-Type -AssemblyName System.Drawing
$code = @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public static class ShellIconExtractor {
  [StructLayout(LayoutKind.Sequential)]
  private struct SIZE { public int cx; public int cy; }

  [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IShellItemImageFactory {
    [PreserveSig]
    int GetImage(SIZE size, int flags, out IntPtr phbm);
  }

  [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
  private static extern int SHCreateItemFromParsingName(string pszPath, IntPtr pbc, [MarshalAs(UnmanagedType.LPStruct)] Guid riid, out IShellItemImageFactory ppv);

  [DllImport("gdi32.dll")]
  private static extern bool DeleteObject(IntPtr hObject);

  [StructLayout(LayoutKind.Sequential)]
  private struct BITMAP {
    public int bmType;
    public int bmWidth;
    public int bmHeight;
    public int bmWidthBytes;
    public ushort bmPlanes;
    public ushort bmBitsPixel;
    public IntPtr bmBits;
  }

  [StructLayout(LayoutKind.Sequential)]
  private struct BITMAPINFOHEADER {
    public int biSize;
    public int biWidth;
    public int biHeight;
    public ushort biPlanes;
    public ushort biBitCount;
    public int biCompression;
    public int biSizeImage;
    public int biXPelsPerMeter;
    public int biYPelsPerMeter;
    public int biClrUsed;
    public int biClrImportant;
  }

  [StructLayout(LayoutKind.Sequential)]
  private struct DIBSECTION {
    public BITMAP dsBm;
    public BITMAPINFOHEADER dsBmih;
    [MarshalAs(UnmanagedType.ByValArray, SizeConst = 3)]
    public int[] dsBitfields;
    public IntPtr dshSection;
    public int dsOffset;
  }

  [DllImport("gdi32.dll")]
  private static extern int GetObject(IntPtr hgdiobj, int cbBuffer, out DIBSECTION lpvObject);

  public static string ExtractPngBase64(string path, int size) {
    Guid iid = new Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b");
    IShellItemImageFactory factory;
    int hr = SHCreateItemFromParsingName(path, IntPtr.Zero, iid, out factory);
    if (hr == 0 && factory != null) {
      IntPtr hBitmap = IntPtr.Zero;
      try {
        SIZE sz = new SIZE { cx = size, cy = size };
        hr = factory.GetImage(sz, 0x05, out hBitmap);
        if (hr == 0 && hBitmap != IntPtr.Zero) {
          DIBSECTION dib;
          if (GetObject(hBitmap, Marshal.SizeOf(typeof(DIBSECTION)), out dib) != 0 &&
              dib.dsBm.bmBitsPixel == 32 &&
              dib.dsBm.bmBits != IntPtr.Zero) {
            using (var src = new Bitmap(dib.dsBm.bmWidth, dib.dsBm.bmHeight, dib.dsBm.bmWidthBytes, PixelFormat.Format32bppArgb, dib.dsBm.bmBits))
            using (var copy = new Bitmap(src)) {
              if (dib.dsBmih.biHeight > 0) {
                copy.RotateFlip(RotateFlipType.RotateNoneFlipY);
              }
              using (var ms = new MemoryStream()) {
                copy.Save(ms, ImageFormat.Png);
                return Convert.ToBase64String(ms.ToArray());
              }
            }
          }
          using (var bmp = Image.FromHbitmap(hBitmap))
          using (var ms = new MemoryStream()) {
            bmp.Save(ms, ImageFormat.Png);
            return Convert.ToBase64String(ms.ToArray());
          }
        }
      } catch {
      } finally {
        if (hBitmap != IntPtr.Zero) DeleteObject(hBitmap);
        Marshal.ReleaseComObject(factory);
      }
    }
    try {
      using (var icon = Icon.ExtractAssociatedIcon(path)) {
        if (icon == null) return "";
        using (var bmp = icon.ToBitmap())
        using (var ms = new MemoryStream()) {
          bmp.Save(ms, ImageFormat.Png);
          return Convert.ToBase64String(ms.ToArray());
        }
      }
    } catch {
      return "";
    }
  }
}
'@
Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing
$paths = ConvertFrom-Json -InputObject $rawInput
$result = @{}
foreach ($p in $paths) {
  if ([string]::IsNullOrWhiteSpace($p) -or -not (Test-Path -LiteralPath $p)) {
    continue
  }
  $b64 = [ShellIconExtractor]::ExtractPngBase64($p, 128)
  if (-not [string]::IsNullOrWhiteSpace($b64)) {
    $result[$p] = $b64
  }
}
Write-Output ($result | ConvertTo-Json -Compress)
`

async function extractWindowsIconsBatch(paths: string[]): Promise<Map<string, string>> {
  const iconMap = new Map<string, string>()
  if (process.platform !== 'win32') {
    return iconMap
  }
  const existingPaths = Array.from(
    new Set(paths.map((item) => item.trim()).filter((p) => p.length > 0 && fs.existsSync(p)))
  )
  if (existingPaths.length === 0) {
    return iconMap
  }

  return new Promise<Map<string, string>>((resolve) => {
    let settled = false
    const finish = (map: Map<string, string>): void => {
      if (!settled) {
        settled = true
        resolve(map)
      }
    }

    try {
      const child = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', WINDOWS_ICON_PS_SCRIPT],
        { windowsHide: true }
      )

      let stdout = ''
      const timer = setTimeout(() => {
        try {
          child.kill()
        } catch {
          // 忽略超时终止异常
        }
        finish(iconMap)
      }, 20000)

      child.stdout.setEncoding('utf-8')
      child.stdout.on('data', (chunk: string) => {
        stdout += chunk
      })

      child.once('error', () => {
        clearTimeout(timer)
        finish(iconMap)
      })

      child.once('close', () => {
        clearTimeout(timer)
        const trimmed = stdout.trim()
        if (!trimmed) {
          finish(iconMap)
          return
        }
        try {
          const parsed = JSON.parse(trimmed) as Record<string, string>
          for (const [key, b64] of Object.entries(parsed)) {
            if (typeof b64 === 'string' && b64.length > 0) {
              iconMap.set(key, `data:image/png;base64,${b64}`)
            }
          }
        } catch {
          // 解析失败直接走 Electron 兜底
        }
        finish(iconMap)
      })

      child.stdin.end(JSON.stringify(existingPaths), 'utf-8')
    } catch {
      finish(iconMap)
    }
  })
}

async function extractIconDataUrl(
  candidatePaths: string[],
  batchMap?: Map<string, string>
): Promise<string | undefined> {
  if (batchMap) {
    for (const filePath of candidatePaths) {
      const hit = batchMap.get(filePath)
      if (hit) {
        return hit
      }
    }
  }
  for (const filePath of candidatePaths) {
    if (!filePath || !fs.existsSync(filePath)) {
      continue
    }
    try {
      const icon = await app.getFileIcon(filePath, { size: 'large' })
      if (!icon.isEmpty()) {
        return icon.toDataURL()
      }
    } catch {
      // 提取失败则继续尝试下一个候选路径
    }
  }
  return undefined
}

interface PendingResolvedEntry {
  name: string
  targetPath: string
  originalPath: string
  isDirectory: boolean
  args?: string
  workingDir?: string
  iconCandidates: string[]
}

function isTargetDirectory(targetPath: string): boolean {
  try {
    return Boolean(targetPath) && fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory()
  } catch {
    return false
  }
}

export async function resolveFilePaths(filePaths: string[]): Promise<ResolvedFileInfo[]> {
  const uniquePaths = Array.from(new Set(filePaths.map((item) => item.trim()).filter(Boolean)))
  const pending: PendingResolvedEntry[] = []
  const allIconCandidates: string[] = []

  for (const originalPath of uniquePaths) {
    if (!fs.existsSync(originalPath)) {
      continue
    }

    const stats = fs.statSync(originalPath)
    const ext = path.extname(originalPath).toLowerCase()
    const baseName = stats.isDirectory()
      ? path.basename(originalPath)
      : path.basename(originalPath, ext) || path.basename(originalPath)

    let targetPath = originalPath
    let args: string | undefined
    let workingDir: string | undefined
    const iconCandidates: string[] = []

    if (ext === '.lnk') {
      try {
        const shortcut = shell.readShortcutLink(originalPath)
        if (shortcut.target && fs.existsSync(shortcut.target)) {
          targetPath = shortcut.target
        }
        if (shortcut.icon && fs.existsSync(shortcut.icon)) {
          iconCandidates.push(shortcut.icon)
        }
        if (shortcut.args && shortcut.args.trim()) {
          args = shortcut.args.trim()
        }
        if (shortcut.cwd && shortcut.cwd.trim()) {
          workingDir = shortcut.cwd.trim()
        }
      } catch {
        // UWP 或特殊快捷方式解析失败时保留原 .lnk 路径兜底
        targetPath = originalPath
      }
    }

    if (targetPath && !iconCandidates.includes(targetPath)) {
      iconCandidates.push(targetPath)
    }
    if (!iconCandidates.includes(originalPath)) {
      iconCandidates.push(originalPath)
    }

    allIconCandidates.push(...iconCandidates)
    pending.push({
      name: baseName,
      targetPath,
      originalPath,
      isDirectory: isTargetDirectory(targetPath),
      args,
      workingDir,
      iconCandidates
    })
  }

  const batchMap = await extractWindowsIconsBatch(allIconCandidates)
  const resolved: ResolvedFileInfo[] = []

  for (const item of pending) {
    const iconDataUrl = await extractIconDataUrl(item.iconCandidates, batchMap)
    resolved.push({
      name: item.name,
      targetPath: item.targetPath,
      originalPath: item.originalPath,
      isDirectory: item.isDirectory,
      args: item.args,
      workingDir: item.workingDir,
      iconDataUrl
    })
  }

  return resolved
}

export function hydrateDirectoryFlags(apps: AppItem[]): AppItem[] {
  return apps.map((item) => ({
    ...item,
    isDirectory: isTargetDirectory(item.targetPath)
  }))
}

const IGNORED_FILENAMES = new Set(['desktop.ini', 'thumbs.db', '.ds_store'])

const directoryListingCache = new Map<
  string,
  { mtimeMs: number; listing: LocalDirectoryListing }
>()
const directoryPreviewCache = new Map<
  string,
  { mtimeMs: number; preview: LocalDirectoryPreview }
>()

function normalizeDirKey(dirPath: string): string {
  return path.resolve(dirPath).toLowerCase()
}

function isIgnoredEntryName(name: string): boolean {
  const lower = name.toLowerCase()
  return IGNORED_FILENAMES.has(lower) || lower.startsWith('.') || lower.startsWith('~$')
}

function compareEntries<T extends { name: string; isDirectory: boolean }>(a: T, b: T): number {
  if (a.isDirectory !== b.isDirectory) {
    return a.isDirectory ? -1 : 1
  }
  return a.name.localeCompare(b.name, getResolvedMainLanguage(), {
    numeric: true,
    sensitivity: 'base'
  })
}

async function readFilteredDirectoryChildren(
  dirPath: string
): Promise<{ mtimeMs: number; childPaths: string[] }> {
  const trimmed = dirPath.trim()
  if (!trimmed || !fs.existsSync(trimmed)) {
    throw new Error(tm('mainErrors.folderNotFound', { path: trimmed }))
  }
  const dirStat = await fs.promises.stat(trimmed)
  if (!dirStat.isDirectory()) {
    throw new Error(tm('mainErrors.notAFolder', { path: trimmed }))
  }

  const dirents = await fs.promises.readdir(trimmed, { withFileTypes: true })
  const items = dirents
    .filter((entry) => !isIgnoredEntryName(entry.name))
    .map((entry) => ({
      name: entry.name,
      isDirectory: entry.isDirectory(),
      fullPath: path.join(trimmed, entry.name)
    }))
    .sort(compareEntries)

  return {
    mtimeMs: dirStat.mtimeMs,
    childPaths: items.map((item) => item.fullPath)
  }
}

function buildPreviewFromEntries(
  dirPath: string,
  entries: LocalDirectoryEntry[]
): LocalDirectoryPreview {
  return {
    dirPath,
    itemCount: entries.length,
    previewItems: entries.slice(0, 9).map((entry) => ({
      name: entry.name,
      isDirectory: entry.isDirectory,
      iconDataUrl: entry.iconDataUrl
    }))
  }
}

export async function listLocalDirectory(
  dirPath: string,
  forceRefresh = false
): Promise<LocalDirectoryListing> {
  const trimmed = dirPath.trim()
  if (!trimmed || !fs.existsSync(trimmed)) {
    throw new Error(tm('mainErrors.folderNotFound', { path: trimmed }))
  }
  const dirStat = await fs.promises.stat(trimmed)
  if (!dirStat.isDirectory()) {
    throw new Error(tm('mainErrors.notAFolder', { path: trimmed }))
  }

  const key = normalizeDirKey(trimmed)
  if (!forceRefresh) {
    const cached = directoryListingCache.get(key)
    if (cached && cached.mtimeMs === dirStat.mtimeMs) {
      return {
        dirPath: trimmed,
        entries: cached.listing.entries
      }
    }
  }

  const { mtimeMs, childPaths } = await readFilteredDirectoryChildren(trimmed)
  const resolved = await resolveFilePaths(childPaths)
  const entries: LocalDirectoryEntry[] = resolved
    .map((item) => ({
      name: item.name,
      targetPath: item.targetPath,
      originalPath: item.originalPath,
      isDirectory: Boolean(item.isDirectory),
      args: item.args,
      workingDir: item.workingDir,
      iconDataUrl: item.iconDataUrl
    }))
    .sort(compareEntries)

  const listing: LocalDirectoryListing = {
    dirPath: trimmed,
    entries
  }

  directoryListingCache.set(key, { mtimeMs, listing })
  directoryPreviewCache.set(key, {
    mtimeMs,
    preview: buildPreviewFromEntries(trimmed, entries)
  })

  return listing
}

export async function getDirectoryPreviews(
  dirPaths: string[],
  forceRefresh = false
): Promise<Record<string, LocalDirectoryPreview>> {
  const uniqueDirs = Array.from(new Set(dirPaths.map((item) => item.trim()).filter(Boolean)))
  const result: Record<string, LocalDirectoryPreview> = {}

  for (const dirPath of uniqueDirs) {
    try {
      if (!fs.existsSync(dirPath)) {
        continue
      }
      const dirStat = await fs.promises.stat(dirPath)
      if (!dirStat.isDirectory()) {
        continue
      }

      const key = normalizeDirKey(dirPath)
      if (!forceRefresh) {
        const cachedListing = directoryListingCache.get(key)
        if (cachedListing && cachedListing.mtimeMs === dirStat.mtimeMs) {
          result[dirPath] = buildPreviewFromEntries(dirPath, cachedListing.listing.entries)
          continue
        }
        const cachedPreview = directoryPreviewCache.get(key)
        if (cachedPreview && cachedPreview.mtimeMs === dirStat.mtimeMs) {
          result[dirPath] = {
            ...cachedPreview.preview,
            dirPath
          }
          continue
        }
      }

      const { mtimeMs, childPaths } = await readFilteredDirectoryChildren(dirPath)
      const previewResolved = await resolveFilePaths(childPaths.slice(0, 9))
      const preview: LocalDirectoryPreview = {
        dirPath,
        itemCount: childPaths.length,
        previewItems: previewResolved.map((item) => ({
          name: item.name,
          isDirectory: Boolean(item.isDirectory),
          iconDataUrl: item.iconDataUrl
        }))
      }
      directoryPreviewCache.set(key, { mtimeMs, preview })
      result[dirPath] = preview
    } catch {
      // 单个目录不可访问或权限不足时跳过，避免阻断其他预览加载
    }
  }

  return result
}

export async function refreshIconsForApps(apps: AppItem[]): Promise<AppItem[]> {
  const paths = apps.map((item) => item.targetPath)
  const batchMap = await extractWindowsIconsBatch(paths)
  const updated: AppItem[] = []

  for (const item of apps) {
    const nextIcon = await extractIconDataUrl([item.targetPath], batchMap)
    updated.push({
      ...item,
      iconDataUrl: nextIcon ?? item.iconDataUrl
    })
  }

  return updated
}

export async function pickLocalFiles(win: BrowserWindow | null): Promise<ResolvedFileInfo[]> {
  const options: Electron.OpenDialogOptions = {
    title: tm('dialogs.pickAppTitle'),
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: tm('dialogs.pickAppFilterApps'), extensions: ['exe', 'lnk', 'bat', 'cmd'] },
      { name: tm('dialogs.pickAppFilterAll'), extensions: ['*'] }
    ]
  }
  const result = win
    ? await dialog.showOpenDialog(win, options)
    : await dialog.showOpenDialog(options)

  if (result.canceled || result.filePaths.length === 0) {
    return []
  }

  return resolveFilePaths(result.filePaths)
}

export async function launchApp(item: AppItem): Promise<void> {
  const target = item.targetPath.trim()
  if (!target) {
    throw new Error(tm('mainErrors.emptyLaunchPath', { name: item.name }))
  }
  if (!fs.existsSync(target)) {
    throw new Error(tm('mainErrors.targetNotFound', { path: target }))
  }

  const ext = path.extname(target).toLowerCase()
  const trimmedArgs = item.args?.trim() ?? ''

  if (trimmedArgs.length > 0 && ext === '.exe') {
    const parsedArgs = parseCommandArgs(trimmedArgs)
    const cwd =
      item.workingDir && fs.existsSync(item.workingDir) ? item.workingDir : path.dirname(target)
    await new Promise<void>((resolve, reject) => {
      try {
        const child = spawn(target, parsedArgs, {
          detached: true,
          stdio: 'ignore',
          cwd
        })
        child.once('error', (err) => {
          reject(new Error(tm('mainErrors.launchFailed', { name: item.name, message: err.message })))
        })
        child.unref()
        // 给 spawn 同步抛错窗口留一拍微任务后再视为启动成功
        setTimeout(resolve, 40)
      } catch (err) {
        reject(
          new Error(
            tm('mainErrors.launchFailed', { name: item.name, message: (err as Error).message })
          )
        )
      }
    })
    return
  }

  const errorMessage = await shell.openPath(target)
  if (errorMessage) {
    throw new Error(tm('mainErrors.launchFailed', { name: item.name, message: errorMessage }))
  }
}

export function openInFolder(targetPath: string): void {
  const trimmed = targetPath.trim()
  if (!trimmed || !fs.existsSync(trimmed)) {
    throw new Error(tm('mainErrors.pathNotFound', { path: trimmed }))
  }
  shell.showItemInFolder(trimmed)
}

export async function launchDirectoryEntry(entry: LocalDirectoryEntry): Promise<void> {
  const target = entry.targetPath.trim()
  if (!target) {
    throw new Error(tm('mainErrors.emptyLaunchPath', { name: entry.name }))
  }
  if (!fs.existsSync(target)) {
    throw new Error(tm('mainErrors.targetNotFound', { path: target }))
  }

  const minimalApp: AppItem = {
    id: target,
    name: entry.name,
    targetPath: target,
    isDirectory: entry.isDirectory,
    args: entry.args,
    workingDir: entry.workingDir,
    category: '',
    order: 0,
    launchCount: 0,
    createdAt: 0
  }
  await launchApp(minimalApp)
}

export async function openDirectoryExternal(dirPath: string): Promise<void> {
  const trimmed = dirPath.trim()
  if (!trimmed || !fs.existsSync(trimmed)) {
    throw new Error(tm('mainErrors.folderNotFound', { path: trimmed }))
  }
  const dirStat = await fs.promises.stat(trimmed)
  if (!dirStat.isDirectory()) {
    throw new Error(tm('mainErrors.notAFolder', { path: trimmed }))
  }
  const errorMessage = await shell.openPath(trimmed)
  if (errorMessage) {
    throw new Error(tm('mainErrors.openFolderFailed', { message: errorMessage }))
  }
}
