import { NextRequest, NextResponse } from 'next/server'
import { getAuth } from '@clerk/nextjs/server'

import { isArenaAdmin } from '@/lib/auth/arenaAdmin'
import { ensureQueuedDomain, getArenaSimilarityDoc, resolveDomainFromElementId } from '@/lib/arena/store'
import { normalizeArenaQueryFromUrl, normalizeDomainKeyFromUrl } from '@/lib/arena/url'
import { client } from '@/sanity/lib/client'

type WatchBody = {
  elementId?: string
  url?: string
  watchList?: boolean
}

export async function POST(req: NextRequest) {
  try {
    const { userId } = getAuth(req)
    if (!isArenaAdmin(userId)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = (await req.json()) as WatchBody
    const { elementId, url } = body || {}
    const shouldWatch = Boolean(body?.watchList)

    let sourceUrl = url || ''
    let domainKey = sourceUrl ? normalizeDomainKeyFromUrl(sourceUrl) : null
    let query = sourceUrl ? normalizeArenaQueryFromUrl(sourceUrl) : null
    if ((!sourceUrl || !domainKey || !query) && elementId) {
      const resolved = await resolveDomainFromElementId(elementId)
      if (resolved) {
        sourceUrl = resolved.url
        domainKey = resolved.domainKey
        query = resolved.query
      }
    }

    if (!domainKey || !query) {
      return NextResponse.json({ error: 'No valid URL/domain found' }, { status: 400 })
    }

    const existing = await getArenaSimilarityDoc(domainKey)
    if (!existing) {
      await ensureQueuedDomain({ domainKey, sourceUrl, query })
    }

    const doc = await getArenaSimilarityDoc(domainKey)
    if (!doc?._id) {
      return NextResponse.json({ error: 'Could not create watch record' }, { status: 500 })
    }

    await client.patch(doc._id).set({ watchList: shouldWatch }).commit()
    return NextResponse.json({ ok: true, watchList: shouldWatch }, { status: 200 })
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || 'Failed to update watch list' },
      { status: 500 }
    )
  }
}
