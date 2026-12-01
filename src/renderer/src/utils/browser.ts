import type { BookmarkNode, SearchEngineId } from '@shared/types'

export interface SearchEngineMeta {
  id: SearchEngineId
  name: string
  placeholder: string
  homeUrl: string
  buildUrl: (query: string) => string
}

export const SEARCH_ENGINES: Record<SearchEngineId, SearchEngineMeta> = {
  baidu: {
    id: 'baidu',
    name: '百度',
    placeholder: '百度一下，或直接输入网址访问（如 github.com）',
    homeUrl: 'https://www.baidu.com/',
    buildUrl: (query: string) => `https://www.baidu.com/s?wd=${encodeURIComponent(query)}`
  },
  google: {
    id: 'google',
    name: 'Google',
    placeholder: '在 Google 上搜索，或直接输入网址访问',
    homeUrl: 'https://www.google.com/',
    buildUrl: (query: string) => `https://www.google.com/search?q=${encodeURIComponent(query)}`
  }
}

export interface BrowserTab {
  id: string
  url: string
  initialUrl: string
  title: string
  favicon?: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
}

export interface ElectronWebviewElement extends HTMLElement {
  src: string
  partition: string
  allowpopups: boolean
  loadURL: (url: string) => Promise<void>
  goBack: () => void
  goForward: () => void
  canGoBack: () => boolean
  canGoForward: () => boolean
  reload: () => void
  stop: () => void
  getURL: () => string
  getTitle: () => string
}

const LOCALHOST_OR_IP_PATTERN =
  /^(localhost|(\d{1,3}\.){3}\d{1,3})(:\d{1,5})?(\/.*)?$/i

const DOMAIN_PATTERN =
  /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(:\d{1,5})?(\/.*)?$/

export function resolveAddressOrSearch(rawInput: string, engine: SearchEngineId): string {
  const trimmed = rawInput.trim()
  const engineMeta = SEARCH_ENGINES[engine] ?? SEARCH_ENGINES.baidu

  if (!trimmed) {
    return engineMeta.homeUrl
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).toString()
    } catch {
      return engineMeta.buildUrl(trimmed)
    }
  }

  if (!/\s/.test(trimmed)) {
    if (LOCALHOST_OR_IP_PATTERN.test(trimmed)) {
      try {
        return new URL(`http://${trimmed}`).toString()
      } catch {
        return engineMeta.buildUrl(trimmed)
      }
    }
    if (DOMAIN_PATTERN.test(trimmed)) {
      try {
        return new URL(`https://${trimmed}`).toString()
      } catch {
        return engineMeta.buildUrl(trimmed)
      }
    }
  }

  return engineMeta.buildUrl(trimmed)
}

export function findBookmarkById(tree: BookmarkNode[], id: string): BookmarkNode | null {
  for (const node of tree) {
    if (node.id === id) {
      return node
    }
    if (node.type === 'folder' && Array.isArray(node.children)) {
      const hit = findBookmarkById(node.children, id)
      if (hit) {
        return hit
      }
    }
  }
  return null
}
