import { NextRequest, NextResponse } from 'next/server'
import { getAuth } from '@clerk/nextjs/server'

import { isArenaAdmin } from '@/lib/auth/arenaAdmin'
import { getArenaSimilarityDoc, resolveDomainFromElementId } from '@/lib/arena/store'
import { isExcludedSocialUrl, normalizeDomainKeyFromUrl } from '@/lib/arena/url'

export async function GET(req: NextRequest) {
  try {
    const { userId } = getAuth(req)
    const canAnalyze = isArenaAdmin(userId)
    const url = req.nextUrl.searchParams.get('url')
    const domain = req.nextUrl.searchParams.get('domain')
    const elementId = req.nextUrl.searchParams.get('elementId')

    let sourceUrl = url || null
    let domainKey: string | null = domain || null
    if (elementId && !domainKey) {
      const resolved = await resolveDomainFromElementId(elementId)
      if (resolved) {
        sourceUrl = sourceUrl || resolved.url
        domainKey = resolved.domainKey
      }
    }
    if (!domainKey && sourceUrl) {
      domainKey = normalizeDomainKeyFromUrl(sourceUrl)
    }

    if (!domainKey) {
      return NextResponse.json(
        {
          data: null,
          canAnalyze,
          isEligible: false,
          reason: 'No valid URL/domain found for this element.',
        },
        { status: 200 }
      )
    }

    const isEligible = sourceUrl ? !isExcludedSocialUrl(sourceUrl) : true
    const doc = await getArenaSimilarityDoc(domainKey)
    return NextResponse.json(
      {
        data: doc,
        canAnalyze,
        isEligible,
      },
      { status: 200 }
    )
  } catch (error) {
    return NextResponse.json(
      {
        error: (error as Error).message || 'Failed to load similarity',
        data: null,
        canAnalyze: false,
        isEligible: false,
      },
      { status: 500 }
    )
  }
}
