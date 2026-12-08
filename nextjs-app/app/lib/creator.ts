/** Who made a saved thing: the X account behind a video, a YouTube channel, an article's author. */
export type Creator = {
  name: string | null;
  /** "@handle" where the platform has one. */
  handle: string | null;
  /** Their profile or channel page. */
  url: string | null;
};

const clean = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** Trims and validates a creator from untrusted input; null when nothing usable is left. */
export function sanitizeCreator(input: unknown): Creator | null {
  if (!input || typeof input !== 'object') return null;
  const o = input as Record<string, unknown>;
  const name = clean(o.name, 120);
  let handle = clean(o.handle, 60);
  if (handle && !handle.startsWith('@')) handle = `@${handle}`;
  if (handle && !/^@[\w.\-]{1,59}$/.test(handle)) handle = null;
  let url = clean(o.url, 500);
  if (url && !/^https?:\/\//i.test(url)) url = null;
  return name || handle || url ? { name, handle, url } : null;
}

/** Profile URLs whose path is the handle, so a pasted link can fill in both. */
const PROFILE_HOSTS: Record<string, (path: string) => string | null> = {
  'x.com': (p) => p.match(/^\/(\w{1,15})\/?$/)?.[1] ?? null,
  'twitter.com': (p) => p.match(/^\/(\w{1,15})\/?$/)?.[1] ?? null,
  'instagram.com': (p) => p.match(/^\/([\w.]{1,30})\/?$/)?.[1] ?? null,
  'tiktok.com': (p) => p.match(/^\/@([\w.]{1,30})\/?$/)?.[1] ?? null,
  'youtube.com': (p) => p.match(/^\/@([\w.\-]{1,30})\/?$/)?.[1] ?? null,
  'dribbble.com': (p) => p.match(/^\/([\w\-]{1,40})\/?$/)?.[1] ?? null,
  'behance.net': (p) => p.match(/^\/([\w\-]{1,40})\/?$/)?.[1] ?? null,
  'are.na': (p) => p.match(/^\/([\w\-]{1,60})\/?$/)?.[1] ?? null,
};

export function handleFromProfileUrl(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    const h = PROFILE_HOSTS[host]?.(u.pathname);
    return h ? `@${h}` : null;
  } catch {
    return null;
  }
}

/** How it reads in the UI: "Name (@handle)", or whichever part exists. */
export function creatorLabel(c: Creator) {
  if (c.name && c.handle) return `${c.name} (${c.handle})`;
  return c.name ?? c.handle ?? (c.url ? c.url.replace(/^https?:\/\/(www\.)?/, '') : '');
}
