const SOCIAL_HOSTS = new Set([
  'instagram.com',
  'www.instagram.com',
  'x.com',
  'www.x.com',
  'twitter.com',
  'www.twitter.com',
  'facebook.com',
  'www.facebook.com',
  'tiktok.com',
  'www.tiktok.com',
  'youtube.com',
  'www.youtube.com',
  'youtu.be',
  'linkedin.com',
  'www.linkedin.com',
  'pinterest.com',
  'www.pinterest.com',
])

function toUrl(input: string): URL | null {
  if (!input || typeof input !== 'string') return null
  const trimmed = input.trim()
  if (!trimmed) return null
  try {
    return new URL(trimmed)
  } catch {
    try {
      return new URL(`https://${trimmed}`)
    } catch {
      return null
    }
  }
}

export function normalizeHost(host: string): string {
  const lowered = (host || '').toLowerCase().trim()
  return lowered.replace(/^www\./, '')
}

export function normalizeDomainKeyFromUrl(url: string): string | null {
  const parsed = toUrl(url)
  if (!parsed) return null
  return normalizeHost(parsed.hostname)
}

export function normalizeArenaQueryFromUrl(url: string): string | null {
  const domain = normalizeDomainKeyFromUrl(url)
  if (!domain) return null
  return domain.split('.').slice(0, 1)[0] || domain
}

export function canonicalizeUrl(input: string): string | null {
  const parsed = toUrl(input)
  if (!parsed) return null
  const host = normalizeHost(parsed.hostname)
  const path = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '')
  return `https://${host}${path}`
}

export function isInexactUrl(input: string): boolean {
  const parsed = toUrl(input)
  if (!parsed) return false
  return parsed.pathname !== '/' && parsed.pathname !== ''
}

export function isExcludedSocialUrl(input: string): boolean {
  const parsed = toUrl(input)
  if (!parsed) return true
  const host = parsed.hostname.toLowerCase()
  return SOCIAL_HOSTS.has(host)
}

export function arenaDocIdForDomain(domainKey: string): string {
  const safe = domainKey.replace(/[^a-z0-9-]/g, '-')
  return `arenaSimilarity-${safe}`
}
