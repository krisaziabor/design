import type { BlockSummary, ChannelSummary, RankedSite } from '@/lib/arena/client'

export type ArenaJobPhase = 'search' | 'blockChannels' | 'channelContents' | 'done'

export type ArenaJobState = {
  phase: ArenaJobPhase
  query: string
  sourceHost: string
  searchPage: number
  searchTotalPages: number | null
  blocks: BlockSummary[]
  blockIndex: number
  blockChannelsPage: number
  blockChannelsTotalPages: number | null
  channels: ChannelSummary[]
  channelIndex: number
  channelContentsPage: number
  channelContentsTotalPages: number | null
  currentChannelSeenUrls: string[]
  rankedSites: RankedSite[]
}

export function createInitialJobState(query: string, sourceHost: string): ArenaJobState {
  return {
    phase: 'search',
    query,
    sourceHost,
    searchPage: 1,
    searchTotalPages: null,
    blocks: [],
    blockIndex: 0,
    blockChannelsPage: 1,
    blockChannelsTotalPages: null,
    channels: [],
    channelIndex: 0,
    channelContentsPage: 1,
    channelContentsTotalPages: null,
    currentChannelSeenUrls: [],
    rankedSites: [],
  }
}

export function coerceJobState(input: any): ArenaJobState | null {
  if (!input || typeof input !== 'object') return null
  if (!input.query || !input.sourceHost) return null
  return {
    phase: input.phase || 'search',
    query: input.query,
    sourceHost: input.sourceHost,
    searchPage: Number(input.searchPage || 1),
    searchTotalPages: input.searchTotalPages == null ? null : Number(input.searchTotalPages),
    blocks: Array.isArray(input.blocks) ? input.blocks : [],
    blockIndex: Number(input.blockIndex || 0),
    blockChannelsPage: Number(input.blockChannelsPage || 1),
    blockChannelsTotalPages: input.blockChannelsTotalPages == null ? null : Number(input.blockChannelsTotalPages),
    channels: Array.isArray(input.channels) ? input.channels : [],
    channelIndex: Number(input.channelIndex || 0),
    channelContentsPage: Number(input.channelContentsPage || 1),
    channelContentsTotalPages: input.channelContentsTotalPages == null ? null : Number(input.channelContentsTotalPages),
    currentChannelSeenUrls: Array.isArray(input.currentChannelSeenUrls) ? input.currentChannelSeenUrls : [],
    rankedSites: Array.isArray(input.rankedSites) ? input.rankedSites : [],
  }
}

export function mergeRankedSites(existing: RankedSite[], counts: Record<string, RankedSite>): RankedSite[] {
  const map: Record<string, RankedSite> = {}
  for (const site of existing) {
    map[site.url] = { ...site }
  }
  for (const site of Object.values(counts)) {
    const prev = map[site.url]
    if (!prev) {
      map[site.url] = { ...site }
      continue
    }
    prev.count += site.count
    prev.inexact = prev.inexact || site.inexact
  }
  return Object.values(map).sort((a, b) => b.count - a.count)
}
