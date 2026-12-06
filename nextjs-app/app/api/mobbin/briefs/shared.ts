import { randomUUID } from 'node:crypto';

export const BRIEF_ID_RE = /^mobbinBrief-[a-f0-9-]{36}$/;
export const KEY_RE = /^[A-Za-z0-9]{6,32}$/;
export const newKey = () => randomUUID().replace(/-/g, '').slice(0, 12);

export function searchItem(key: string, s: { query: string; platform: 'ios' | 'web'; why?: string | null }, now: string) {
  return {
    _key: key,
    _type: 'mobbinSearch',
    query: s.query,
    platform: s.platform,
    ...(s.why ? { why: s.why } : {}),
    status: 'queued',
    requestedAt: now,
  };
}
