'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'

type ArenaSimilarityResponse = {
  data: {
    status?: 'idle' | 'queued' | 'processing' | 'complete' | 'failed'
    watchList?: boolean
    blocks?: Array<{ id: number; title?: string; sourceUrl?: string }>
    channels?: Array<{ slug: string; title?: string; matchCount?: number }>
    rankedSites?: Array<{ url: string; host: string; count: number; inexact: boolean }>
    lastError?: string
    computedAt?: string
  } | null
  canAnalyze: boolean
  isEligible: boolean
  reason?: string
  error?: string
}

interface ArenaSimilaritySectionProps {
  element: { _id: string; url?: string | null } | null
  className?: string
}

export default function ArenaSimilaritySection({ element, className }: ArenaSimilaritySectionProps) {
  const [loading, setLoading] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [watchLoading, setWatchLoading] = useState(false)
  const [response, setResponse] = useState<ArenaSimilarityResponse | null>(null)

  const status = response?.data?.status
  const shouldPoll = status === 'queued' || status === 'processing'

  const load = useCallback(async () => {
    if (!element?._id) return
    setLoading(true)
    try {
      const res = await fetch(`/api/arena/similarity?elementId=${encodeURIComponent(element._id)}`)
      const data = (await res.json()) as ArenaSimilarityResponse
      setResponse(data)
    } catch {
      setResponse({
        data: null,
        canAnalyze: false,
        isEligible: false,
        error: 'Failed to load Are.na results',
      })
    } finally {
      setLoading(false)
    }
  }, [element?._id])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!shouldPoll) return
    const timer = setInterval(() => {
      load()
    }, 5000)
    return () => clearInterval(timer)
  }, [load, shouldPoll])

  const hasPublicData = useMemo(() => {
    const doc = response?.data
    if (!doc) return false
    return Boolean((doc.blocks?.length || 0) + (doc.channels?.length || 0) + (doc.rankedSites?.length || 0))
  }, [response])

  const canAnalyze = response?.canAnalyze && response?.isEligible

  async function triggerAnalyze() {
    if (!element?._id) return
    setAnalyzing(true)
    try {
      const res = await fetch('/api/arena/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ elementId: element._id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || 'Could not queue analysis')
      toast.success('Are.na analysis queued')
      await load()
    } catch (error) {
      toast.error((error as Error).message || 'Could not queue analysis')
    } finally {
      setAnalyzing(false)
    }
  }

  async function toggleWatchList(value: boolean) {
    if (!element?._id) return
    setWatchLoading(true)
    try {
      const res = await fetch('/api/arena/watch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ elementId: element._id, watchList: value }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || 'Could not update watch list')
      toast.success(value ? 'Added to watch list' : 'Removed from watch list')
      await load()
    } catch (error) {
      toast.error((error as Error).message || 'Could not update watch list')
    } finally {
      setWatchLoading(false)
    }
  }

  if (!element?.url) return null
  if (!loading && !response?.canAnalyze && !hasPublicData) return null

  return (
    <section className={className}>
      <div className="section-title mb-2">Similar websites (Are.na)</div>
      {loading && <p className="text-sm text-default-light dark:text-default-dark">Loading…</p>}

      {!loading && response?.error && (
        <p className="text-sm text-red-500">{response.error}</p>
      )}

      {!loading && response && !response.isEligible && response.canAnalyze && (
        <p className="text-sm text-default-light dark:text-default-dark">
          This URL is excluded from Are.na matching (social media).
        </p>
      )}

      {!loading && canAnalyze && (
        <div className="flex items-center gap-3 mb-3">
          <button
            type="button"
            className="text-sm font-semibold text-default-light dark:text-default-dark hover:text-selected-light dark:hover:text-selected-dark"
            onClick={triggerAnalyze}
            disabled={analyzing}
          >
            {analyzing ? 'Queuing…' : 'Find similar websites'}
          </button>
          <button
            type="button"
            className="text-sm text-default-light dark:text-default-dark hover:text-selected-light dark:hover:text-selected-dark"
            onClick={() => toggleWatchList(!response?.data?.watchList)}
            disabled={watchLoading}
          >
            {watchLoading
              ? 'Saving…'
              : response?.data?.watchList
                ? 'Remove from watch list'
                : 'Add to watch list'}
          </button>
        </div>
      )}

      {!loading && response?.data?.status && (
        <p className="text-xs text-default-light dark:text-default-dark mb-2">
          Status: {response.data.status}
          {response.data.computedAt ? ` · Updated ${new Date(response.data.computedAt).toLocaleString()}` : ''}
        </p>
      )}

      {!loading && response?.data?.lastError && (
        <p className="text-xs text-red-500 mb-2">{response.data.lastError}</p>
      )}

      {!loading && hasPublicData && (
        <div className="flex flex-col gap-2">
          <details>
            <summary className="cursor-pointer text-sm text-default-light dark:text-default-dark">
              Blocks ({response?.data?.blocks?.length || 0})
            </summary>
            <div className="mt-2 flex flex-col gap-1">
              {(response?.data?.blocks || []).map((block) => (
                <div key={block.id} className="text-xs text-default-light dark:text-default-dark break-all">
                  {block.title || `Block ${block.id}`}
                  {block.sourceUrl ? ` · ${block.sourceUrl}` : ''}
                </div>
              ))}
            </div>
          </details>

          <details>
            <summary className="cursor-pointer text-sm text-default-light dark:text-default-dark">
              Channels ({response?.data?.channels?.length || 0})
            </summary>
            <div className="mt-2 flex flex-col gap-1">
              {(response?.data?.channels || []).map((channel) => (
                <div key={channel.slug} className="text-xs text-default-light dark:text-default-dark break-all">
                  {channel.title || channel.slug}
                  {typeof channel.matchCount === 'number' ? ` · ${channel.matchCount}` : ''}
                </div>
              ))}
            </div>
          </details>

          <details open>
            <summary className="cursor-pointer text-sm text-default-light dark:text-default-dark">
              Other websites ({response?.data?.rankedSites?.length || 0})
            </summary>
            <div className="mt-2 flex flex-col gap-2">
              {(response?.data?.rankedSites || []).slice(0, 50).map((site) => (
                <a
                  key={site.url}
                  href={site.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-default-light dark:text-default-dark hover:text-selected-light dark:hover:text-selected-dark break-all"
                >
                  {site.url} · {site.count}
                  {site.inexact ? ' · inexact' : ''}
                </a>
              ))}
            </div>
          </details>
        </div>
      )}

      {!loading && !hasPublicData && !canAnalyze && (
        <p className="text-sm text-default-light dark:text-default-dark">
          No public Are.na matches yet.
        </p>
      )}
    </section>
  )
}
