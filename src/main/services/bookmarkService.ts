import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { BookmarkNode, BookmarkSource, BrowserProfileInfo } from '@shared/types'
import { tm } from './i18n'

interface ChromeRawNode {
  id?: string
  name?: string
  type?: string
  url?: string
  date_added?: string
  children?: ChromeRawNode[]
}

interface ChromeBookmarksFile {
  roots?: {
    bookmark_bar?: ChromeRawNode
    other?: ChromeRawNode
  }
}

function buildFaviconUrl(rawUrl: string): string | undefined {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return undefined
    }
    return `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(parsed.hostname)}`
  } catch {
    return undefined
  }
}

function isAllowedHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function convertRawNodes(
  nodes: ChromeRawNode[] | undefined,
  source: BookmarkSource
): BookmarkNode[] {
  if (!Array.isArray(nodes)) {
    return []
  }

  const result: BookmarkNode[] = []
  for (const node of nodes) {
    if (!node || typeof node !== 'object') {
      continue
    }
    const title =
      typeof node.name === 'string' && node.name.trim()
        ? node.name.trim()
        : tm('mainErrors.untitledBookmark')
    const idPrefix = `${source}-${node.id ?? crypto.randomUUID()}`

    if (node.type === 'folder') {
      const children = convertRawNodes(node.children, source)
      result.push({
        id: idPrefix,
        title,
        type: 'folder',
        source,
        children,
        dateAdded: node.date_added ? Number(node.date_added) || undefined : undefined
      })
      continue
    }

    if (node.type === 'url' && typeof node.url === 'string' && isAllowedHttpUrl(node.url)) {
      result.push({
        id: idPrefix,
        title,
        type: 'url',
        url: node.url,
        faviconUrl: buildFaviconUrl(node.url),
        source,
        dateAdded: node.date_added ? Number(node.date_added) || undefined : undefined
      })
    }
  }
  return result
}

async function readProfileDisplayName(profileDir: string, fallbackName: string): Promise<string> {
  const prefPath = path.join(profileDir, 'Preferences')
  try {
    const content = await fs.promises.readFile(prefPath, 'utf-8')
    const parsed = JSON.parse(content) as { profile?: { name?: string } }
    const name = parsed?.profile?.name?.trim()
    return name || fallbackName
  } catch {
    return fallbackName
  }
}

export async function detectBrowserProfiles(): Promise<BrowserProfileInfo[]> {
  const localAppData = process.env.LOCALAPPDATA
  if (!localAppData) {
    return []
  }

  const browserRoots: Array<{ browser: 'chrome' | 'edge'; userDataDir: string }> = [
    { browser: 'chrome', userDataDir: path.join(localAppData, 'Google', 'Chrome', 'User Data') },
    { browser: 'edge', userDataDir: path.join(localAppData, 'Microsoft', 'Edge', 'User Data') }
  ]

  const found: BrowserProfileInfo[] = []

  for (const root of browserRoots) {
    if (!fs.existsSync(root.userDataDir)) {
      continue
    }
    let entries: fs.Dirent[]
    try {
      entries = await fs.promises.readdir(root.userDataDir, { withFileTypes: true })
    } catch {
      continue
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue
      }
      if (entry.name !== 'Default' && !entry.name.startsWith('Profile ')) {
        continue
      }
      const profileDir = path.join(root.userDataDir, entry.name)
      const bookmarksPath = path.join(profileDir, 'Bookmarks')
      if (!fs.existsSync(bookmarksPath)) {
        continue
      }
      const profileName = await readProfileDisplayName(profileDir, entry.name)
      found.push({
        browser: root.browser,
        profileName,
        bookmarksPath
      })
    }
  }

  return found
}

export function inferBrowserFromPath(bookmarksPath: string): 'chrome' | 'edge' {
  const normalized = bookmarksPath.toLowerCase()
  return normalized.includes('microsoft\\edge') || normalized.includes('microsoft/edge')
    ? 'edge'
    : 'chrome'
}

export async function parseChromeBookmarks(
  bookmarksPath: string,
  browser: 'chrome' | 'edge'
): Promise<BookmarkNode[]> {
  if (!bookmarksPath || !fs.existsSync(bookmarksPath)) {
    throw new Error(
      tm('mainErrors.bookmarksNotFound', {
        path: bookmarksPath || tm('mainErrors.bookmarksPathUnset')
      })
    )
  }

  const content = await fs.promises.readFile(bookmarksPath, 'utf-8')
  const parsed = JSON.parse(content) as ChromeBookmarksFile
  const barChildren = convertRawNodes(parsed.roots?.bookmark_bar?.children, browser)
  const otherChildren = convertRawNodes(parsed.roots?.other?.children, browser)

  if (otherChildren.length > 0) {
    barChildren.push({
      id: `${browser}-other-bookmarks`,
      title: tm('mainErrors.otherBookmarks'),
      type: 'folder',
      source: browser,
      children: otherChildren
    })
  }

  return barChildren
}

export function mergeSyncedBookmarks(
  existing: BookmarkNode[],
  synced: BookmarkNode[]
): BookmarkNode[] {
  const manualNodes = existing.filter((node) => node.source === 'manual')
  return [...manualNodes, ...synced]
}
