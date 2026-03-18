import { canonicalizeUrl, isInexactUrl, normalizeDomainKeyFromUrl, normalizeHost } from '@/lib/arena/url'

const BASE_URL = 'https://api.are.na/v2'
const MIN_DELAY_MS = 1050

type ArenaSearchBlock = {
  id: number
  title?: string
  source?: { url?: string | null } | null
}

type ArenaChannel = {
  slug?: string
  title?: string
}

type ArenaPageResponse<T> = {
  current_page?: number
  total_pages?: number
  contents?: T[]
  channels?: T[]
  blocks?: T[]
}

export type RankedSite = {
  url: string
  host: string
  count: number
  inexact: boolean
}

export type ChannelSummary = {
  slug: string
  title?: string
  matchCount: number
}

export type BlockSummary = {
  id: number
  title: string
  sourceUrl: string
}

let nextAllowedAt = 0

async function throttle() {
  const now = Date.now()
  const waitMs = Math.max(0, nextAllowedAt - now)
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs))
  }
  nextAllowedAt = Date.now() + MIN_DELAY_MS
}

export async function arenaGet<T>(path: string): Promise<{ data: T | null; status: number }> {
  await throttle()
  const response = await fetch(`${BASE_URL}${path}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  })

  if (response.status === 401) {
    return { data: null, status: 401 }
  }

  if (!response.ok) {
    throw new Error(`Are.na request failed: ${response.status} ${response.statusText}`)
  }

  const data = (await response.json()) as T
  return { data, status: response.status }
}

export async function searchBlocksPage(query: string, page: number) {
  const encoded = encodeURIComponent(query)
  const { data } = await arenaGet<ArenaPageResponse<ArenaSearchBlock>>(`/search/blocks?q=${encoded}&page=${page}`)
  return {
    blocks: data?.blocks || [],
    totalPages: data?.total_pages || 1,
  }
}

export async function blockChannelsPage(blockId: number, page: number) {
  const { data, status } = await arenaGet<ArenaPageResponse<ArenaChannel>>(`/blocks/${blockId}/channels?page=${page}`)
  return {
    channels: data?.channels || [],
    totalPages: data?.total_pages || 1,
    status,
  }
}

export async function channelContentsPage(slug: string, page: number) {
  const { data, status } = await arenaGet<ArenaPageResponse<any>>(`/channels/${slug}/contents?page=${page}`)
  return {
    contents: data?.contents || [],
    totalPages: data?.total_pages || 1,
    status,
  }
}

export function toBlockSummary(block: ArenaSearchBlock): BlockSummary | null {
  if (!block?.id) return null
  return {
    id: block.id,
    title: block.title || `Block ${block.id}`,
    sourceUrl: block.source?.url || '',
  }
}

function maybePush(urls: string[], value?: string | null) {
  if (!value || typeof value !== 'string') return
  urls.push(value)
}

export function extractUrlsFromArenaContent(content: any): string[] {
  const urls: string[] = []
  maybePush(urls, content?.source?.url)
  maybePush(urls, content?.url)
  maybePush(urls, content?.image?.original?.url)
  maybePush(urls, content?.attachment?.url)
  maybePush(urls, content?.embed?.url)
  return urls
}

export function rankUrlsFromChannelUrls(channelUrls: Set<string>, counts: Record<string, RankedSite>) {
  for (const originalUrl of channelUrls) {
    const canonical = canonicalizeUrl(originalUrl)
    if (!canonical) continue
    const host = normalizeDomainKeyFromUrl(canonical)
    if (!host) continue
    const existing = counts[canonical]
    if (!existing) {
      counts[canonical] = {
        url: canonical,
        host: normalizeHost(host),
        count: 1,
        inexact: isInexactUrl(canonical),
      }
      continue
    }
    existing.count += 1
    existing.inexact = existing.inexact || isInexactUrl(canonical)
  }
}
