import { NextRequest, NextResponse } from 'next/server'

import {
  blockChannelsPage,
  channelContentsPage,
  extractUrlsFromArenaContent,
  rankUrlsFromChannelUrls,
  searchBlocksPage,
  toBlockSummary,
  type RankedSite,
} from '@/lib/arena/client'
import { coerceJobState, createInitialJobState } from '@/lib/arena/job'
import { getArenaSimilarityDoc } from '@/lib/arena/store'
import { canonicalizeUrl, isExcludedSocialUrl } from '@/lib/arena/url'
import { client } from '@/sanity/lib/client'

export const maxDuration = 60

const MAX_CALLS_PER_RUN = 40

function hasCronAuth(req: NextRequest): boolean {
  const expected = process.env.CRON_SECRET
  if (!expected) return Boolean(req.headers.get('x-vercel-cron'))
  const auth = req.headers.get('authorization') || ''
  if (auth.startsWith('Bearer ') && auth.slice(7) === expected) return true
  const qsSecret = req.nextUrl.searchParams.get('secret')
  if (qsSecret && qsSecret === expected) return true
  return Boolean(req.headers.get('x-vercel-cron'))
}

function sanitizeRankedSites(items: RankedSite[], sourceHost: string): RankedSite[] {
  return items
    .filter((item) => item.host !== sourceHost)
    .filter((item) => !isExcludedSocialUrl(item.url))
    .sort((a, b) => b.count - a.count)
    .slice(0, 100)
}

async function queueStaleWatchlistDocs() {
  const threshold = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const staleDocs = await client.fetch<Array<{ _id: string; domainKey: string; sourceUrls?: string[] }>>(
    `*[
      _type == "arenaSimilarity" &&
      watchList == true &&
      (status == "complete" || status == "failed" || status == "idle") &&
      (!defined(computedAt) || computedAt < $threshold)
    ][0...25]{_id, domainKey, sourceUrls}`,
    { threshold }
  )
  for (const doc of staleDocs) {
    const query = (doc.domainKey || '').split('.')[0]
    await client
      .patch(doc._id)
      .set({
        status: 'queued',
        lastError: null,
        lastRunAt: new Date().toISOString(),
        job: createInitialJobState(query || doc.domainKey, doc.domainKey),
      })
      .commit()
  }
}

async function pickJobDoc() {
  return client.fetch<{ _id: string; domainKey: string; job?: any; blocks?: any[]; channels?: any[]; rankedSites?: any[] } | null>(
    `*[_type == "arenaSimilarity" && (status == "queued" || status == "processing")] | order(_updatedAt asc)[0]{
      _id,
      domainKey,
      job,
      blocks,
      channels,
      rankedSites
    }`
  )
}

function finalizeChannel(state: any, channelSlug: string, rankedCounts: Record<string, RankedSite>) {
  const channelSeenSet = new Set<string>(state.currentChannelSeenUrls || [])
  rankUrlsFromChannelUrls(channelSeenSet, rankedCounts)
  const channelList = Array.isArray(state.channels) ? [...state.channels] : []
  const channelIdx = channelList.findIndex((item) => item.slug === channelSlug)
  if (channelIdx >= 0) {
    channelList[channelIdx] = {
      ...channelList[channelIdx],
      matchCount: channelSeenSet.size,
    }
  }
  state.channels = channelList
  state.currentChannelSeenUrls = []
  state.channelIndex += 1
  state.channelContentsPage = 1
  state.channelContentsTotalPages = null
}

async function runWorker(req: NextRequest) {
  if (!hasCronAuth(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let activeDocId: string | null = null
  try {
    await queueStaleWatchlistDocs()

    const doc = await pickJobDoc()
    if (!doc?._id) {
      return NextResponse.json({ ok: true, processed: false, reason: 'No queued jobs.' }, { status: 200 })
    }
    activeDocId = doc._id

    const sourceHost = doc.domainKey
    const existingDoc = await getArenaSimilarityDoc(sourceHost)
    const initialState =
      coerceJobState(existingDoc?.job) ||
      createInitialJobState(sourceHost.split('.')[0] || sourceHost, sourceHost)
    const rankedCounts: Record<string, RankedSite> = {}
    for (const item of Array.isArray(initialState.rankedSites) ? initialState.rankedSites : []) {
      if (item?.url && item?.host) rankedCounts[item.url] = item
    }

    let state = { ...initialState }
    let calls = 0

    await client.patch(doc._id).set({ status: 'processing', lastRunAt: new Date().toISOString(), lastError: null }).commit()

    while (calls < MAX_CALLS_PER_RUN && state.phase !== 'done') {
      if (state.phase === 'search') {
        const { blocks, totalPages } = await searchBlocksPage(state.query, state.searchPage)
        calls += 1
        state.searchTotalPages = totalPages
        const nextBlocks = blocks
          .map(toBlockSummary)
          .filter(Boolean)
          .filter((block: any) => block.sourceUrl && canonicalizeUrl(block.sourceUrl))
        const dedupe = new Set<number>(state.blocks.map((item: any) => item.id))
        for (const block of nextBlocks as any[]) {
          if (!dedupe.has(block.id)) {
            state.blocks.push(block)
            dedupe.add(block.id)
          }
        }
        if (state.searchPage >= (state.searchTotalPages || 1)) {
          state.phase = 'blockChannels'
          state.blockIndex = 0
          state.blockChannelsPage = 1
          state.blockChannelsTotalPages = null
        } else {
          state.searchPage += 1
        }
        continue
      }

      if (state.phase === 'blockChannels') {
        if (state.blockIndex >= state.blocks.length) {
          state.phase = 'channelContents'
          state.channelIndex = 0
          state.channelContentsPage = 1
          state.channelContentsTotalPages = null
          state.currentChannelSeenUrls = []
          continue
        }

        const currentBlock = state.blocks[state.blockIndex]
        const { channels, totalPages, status } = await blockChannelsPage(currentBlock.id, state.blockChannelsPage)
        calls += 1
        if (status === 401) {
          state.blockIndex += 1
          state.blockChannelsPage = 1
          state.blockChannelsTotalPages = null
          continue
        }

        state.blockChannelsTotalPages = totalPages
        const existingBySlug = new Map(state.channels.map((item: any) => [item.slug, item]))
        for (const channel of channels) {
          if (!channel?.slug) continue
          const prev = existingBySlug.get(channel.slug)
          if (prev) continue
          const created = {
            slug: channel.slug,
            title: channel.title || channel.slug,
            matchCount: 0,
          }
          state.channels.push(created)
          existingBySlug.set(channel.slug, created)
        }
        if (state.blockChannelsPage >= (state.blockChannelsTotalPages || 1)) {
          state.blockIndex += 1
          state.blockChannelsPage = 1
          state.blockChannelsTotalPages = null
        } else {
          state.blockChannelsPage += 1
        }
        continue
      }

      if (state.phase === 'channelContents') {
        if (state.channelIndex >= state.channels.length) {
          state.phase = 'done'
          continue
        }
        const currentChannel = state.channels[state.channelIndex]
        const channelSlug = currentChannel.slug
        const { contents, totalPages, status } = await channelContentsPage(channelSlug, state.channelContentsPage)
        calls += 1
        if (status === 401) {
          finalizeChannel(state, channelSlug, rankedCounts)
          continue
        }

        state.channelContentsTotalPages = totalPages
        const seenUrls = new Set<string>(state.currentChannelSeenUrls || [])
        for (const content of contents) {
          const extracted = extractUrlsFromArenaContent(content)
          for (const raw of extracted) {
            const canonical = canonicalizeUrl(raw)
            if (!canonical) continue
            seenUrls.add(canonical)
          }
        }
        state.currentChannelSeenUrls = Array.from(seenUrls)

        if (state.channelContentsPage >= (state.channelContentsTotalPages || 1)) {
          finalizeChannel(state, channelSlug, rankedCounts)
        } else {
          state.channelContentsPage += 1
        }
      }
    }

    state.rankedSites = sanitizeRankedSites(
      Object.values(rankedCounts),
      state.sourceHost
    )

    if (state.phase === 'done') {
      await client
        .patch(doc._id)
        .set({
          status: 'complete',
          blocks: state.blocks,
          channels: state.channels,
          rankedSites: state.rankedSites,
          job: state,
          computedAt: new Date().toISOString(),
          lastRunAt: new Date().toISOString(),
          lastError: null,
        })
        .commit()
      return NextResponse.json({ ok: true, processed: true, status: 'complete' }, { status: 200 })
    }

    await client
      .patch(doc._id)
      .set({
        status: 'processing',
        blocks: state.blocks,
        channels: state.channels,
        rankedSites: state.rankedSites,
        job: state,
        lastRunAt: new Date().toISOString(),
      })
      .commit()

    return NextResponse.json(
      {
        ok: true,
        processed: true,
        status: 'processing',
        calls,
      },
      { status: 200 }
    )
  } catch (error) {
    const message = (error as Error).message || 'Worker failed'
    if (activeDocId) {
      await client
        .patch(activeDocId)
        .set({
          status: 'failed',
          lastError: message,
          lastRunAt: new Date().toISOString(),
        })
        .commit()
    }
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  return runWorker(req)
}

export async function GET(req: NextRequest) {
  return runWorker(req)
}
