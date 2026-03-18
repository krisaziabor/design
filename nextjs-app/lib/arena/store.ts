import { client } from '@/sanity/lib/client'
import { arenaDocIdForDomain, normalizeArenaQueryFromUrl, normalizeDomainKeyFromUrl } from '@/lib/arena/url'
import { createInitialJobState } from '@/lib/arena/job'

export type ArenaSimilarityDoc = {
  _id: string
  _type: 'arenaSimilarity'
  domainKey: string
  displayDomain?: string
  sourceUrls?: string[]
  status?: 'idle' | 'queued' | 'processing' | 'complete' | 'failed'
  watchList?: boolean
  blocks?: Array<{ id: number; title?: string; sourceUrl?: string }>
  channels?: Array<{ slug: string; title?: string; matchCount?: number }>
  rankedSites?: Array<{ url: string; host: string; count: number; inexact: boolean }>
  job?: any
  computedAt?: string
  lastRunAt?: string
  lastError?: string
}

export async function resolveDomainFromElementId(elementId: string): Promise<{ url: string; domainKey: string; query: string } | null> {
  const element = await client.fetch<{ url?: string } | null>(
    '*[_type == "elements" && _id == $id][0]{url}',
    { id: elementId }
  )
  if (!element?.url) return null
  const domainKey = normalizeDomainKeyFromUrl(element.url)
  const query = normalizeArenaQueryFromUrl(element.url)
  if (!domainKey || !query) return null
  return { url: element.url, domainKey, query }
}

export async function getArenaSimilarityDoc(domainKey: string): Promise<ArenaSimilarityDoc | null> {
  return client.fetch<ArenaSimilarityDoc | null>(
    '*[_type == "arenaSimilarity" && domainKey == $domainKey][0]',
    { domainKey }
  )
}

export async function ensureQueuedDomain(params: {
  domainKey: string
  sourceUrl?: string
  query: string
}) {
  const { domainKey, sourceUrl, query } = params
  const existing = await getArenaSimilarityDoc(domainKey)
  const docId = existing?._id || arenaDocIdForDomain(domainKey)
  const sourceUrls = new Set<string>(Array.isArray(existing?.sourceUrls) ? existing!.sourceUrls : [])
  if (sourceUrl) sourceUrls.add(sourceUrl)
  const job = createInitialJobState(query, domainKey)
  await client.createOrReplace({
    _id: docId,
    _type: 'arenaSimilarity',
    domainKey,
    displayDomain: domainKey,
    sourceUrls: Array.from(sourceUrls),
    status: 'queued',
    watchList: Boolean(existing?.watchList),
    blocks: Array.isArray(existing?.blocks) ? existing!.blocks : [],
    channels: Array.isArray(existing?.channels) ? existing!.channels : [],
    rankedSites: Array.isArray(existing?.rankedSites) ? existing!.rankedSites : [],
    job,
    lastRunAt: new Date().toISOString(),
    computedAt: existing?.computedAt || null,
    lastError: null,
  })
  return docId
}
