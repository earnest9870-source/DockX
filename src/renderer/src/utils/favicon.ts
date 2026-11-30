import type { BookmarkNode } from '@shared/types'

const GRADIENT_PALETTES = [
  'from-sky-500 to-blue-600',
  'from-violet-500 to-purple-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-indigo-500 to-cyan-600',
  'from-fuchsia-500 to-rose-500'
]

export function getHostname(rawUrl?: string): string {
  if (!rawUrl) {
    return ''
  }
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '')
  } catch {
    return rawUrl
  }
}

export function getGradientBySeed(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return GRADIENT_PALETTES[hash % GRADIENT_PALETTES.length]
}

export function getMonogram(title: string, fallbackUrl?: string): string {
  const cleanTitle = title.trim()
  if (cleanTitle.length > 0) {
    return cleanTitle.slice(0, 1).toUpperCase()
  }
  const host = getHostname(fallbackUrl)
  return host ? host.slice(0, 1).toUpperCase() : 'W'
}

export function fuzzyMatchText(query: string, ...targets: Array<string | undefined>): boolean {
  const q = query.trim().toLowerCase()
  if (!q) {
    return true
  }
  const tokens = q.split(/\s+/).filter(Boolean)
  const haystack = targets
    .filter((t): t is string => Boolean(t))
    .join(' ')
    .toLowerCase()

  return tokens.every((token) => haystack.includes(token))
}

export interface FlattenedBookmarkMatch {
  node: BookmarkNode
  pathLabel: string
}

export function flattenBookmarkUrls(
  nodes: BookmarkNode[],
  parentPath: string[] = []
): FlattenedBookmarkMatch[] {
  const results: FlattenedBookmarkMatch[] = []
  for (const node of nodes) {
    if (node.type === 'url') {
      results.push({
        node,
        pathLabel: parentPath.length > 0 ? parentPath.join(' / ') : '书签根目录'
      })
    } else if (node.type === 'folder' && Array.isArray(node.children)) {
      results.push(...flattenBookmarkUrls(node.children, [...parentPath, node.title]))
    }
  }
  return results
}

export function countBookmarkUrls(node: BookmarkNode): number {
  if (node.type === 'url') {
    return 1
  }
  if (!Array.isArray(node.children)) {
    return 0
  }
  return node.children.reduce((sum, child) => sum + countBookmarkUrls(child), 0)
}
