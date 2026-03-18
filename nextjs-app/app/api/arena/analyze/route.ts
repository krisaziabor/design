import { NextRequest, NextResponse } from 'next/server'
import { getAuth } from '@clerk/nextjs/server'

import { isArenaAdmin } from '@/lib/auth/arenaAdmin'
import { ensureQueuedDomain, resolveDomainFromElementId } from '@/lib/arena/store'
import { isExcludedSocialUrl, normalizeArenaQueryFromUrl, normalizeDomainKeyFromUrl } from '@/lib/arena/url'

type AnalyzeBody = {
  elementId?: string
  url?: string
}

export async function POST(req: NextRequest) {
  try {
    const { userId } = getAuth(req)
    if (!isArenaAdmin(userId)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = (await req.json()) as AnalyzeBody
    const { elementId, url } = body || {}

    let sourceUrl = url || ''
    let domainKey = sourceUrl ? normalizeDomainKeyFromUrl(sourceUrl) : null
    let query = sourceUrl ? normalizeArenaQueryFromUrl(sourceUrl) : null

    if ((!domainKey || !query || !sourceUrl) && elementId) {
      const resolved = await resolveDomainFromElementId(elementId)
      if (resolved) {
        sourceUrl = resolved.url
        domainKey = resolved.domainKey
        query = resolved.query
      }
    }

    if (!sourceUrl || !domainKey || !query) {
      return NextResponse.json({ error: 'No valid URL found.' }, { status: 400 })
    }

    if (isExcludedSocialUrl(sourceUrl)) {
      return NextResponse.json({ error: 'Social media URLs are excluded.' }, { status: 400 })
    }

    const docId = await ensureQueuedDomain({ domainKey, sourceUrl, query })
    return NextResponse.json(
      {
        ok: true,
        domainKey,
        docId,
        status: 'queued',
      },
      { status: 202 }
    )
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || 'Failed to queue analysis' },
      { status: 500 }
    )
  }
}
