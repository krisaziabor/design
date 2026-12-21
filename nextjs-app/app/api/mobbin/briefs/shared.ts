import { randomUUID } from 'node:crypto';
import { sourceOf, type ResearchSource } from '@/app/lib/mobbin-types';

export const BRIEF_ID_RE = /^mobbinBrief-[a-f0-9-]{36}$/;
export const KEY_RE = /^[A-Za-z0-9]{6,32}$/;
export const newKey = () => randomUUID().replace(/-/g, '').slice(0, 12);

export function searchItem(
  key: string,
  s: { query: string; platform: 'ios' | 'web'; why?: string | null; source?: ResearchSource; trait?: string | null; leap?: boolean },
  now: string,
) {
  return {
    _key: key,
    _type: 'mobbinSearch',
    source: sourceOf(s.source),
    query: s.query,
    platform: s.platform,
    ...(s.why ? { why: s.why } : {}),
    ...(s.trait ? { trait: s.trait, leap: Boolean(s.leap) } : {}),
    status: 'queued',
    requestedAt: now,
  };
}
