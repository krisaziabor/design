import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { writeClient } from '@/sanity/lib/write-client';
import type { AccessCount, AccessStatus, PendingAccess, SharedImage, ShareStatus } from './share-types';

/**
 * One-time share links, to an item or a research page (see share-research.ts). A link is /s/<token>, where the token is 32 random bytes; only
 * its SHA-256 is stored. Visiting the link shows nothing about it until the
 * visitor presses View (so chat link previews can't use it up). That claims the link for
 * the visitor's browser: a second secret goes into a cookie scoped to /s/<token>, its hash
 * onto the link, and for 24 hours that browser (and only it) can see it. Links
 * nobody opens expire after 7 days; any link can be revoked.
 *
 * Anyone holding a link that has been opened, or has expired, can ask for access, while
 * they still have it or afterwards. Each request belongs to the browser it came from. Once
 * the owner approves it (in Review, or the share dialog), that browser gets a View button
 * for another 24 hours. Revoking the link ends all of it.
 */

export const UNOPENED_DAYS = 7;
export const VIEW_HOURS = 24;
export const VIEWER_COOKIE = 'lib_share';
/** Outlasts the viewing, so a browser that comes back later is still known. What it may see is decided here, never by the cookie. */
export const COOKIE_DAYS = 30;
const MAX_PENDING = 5;
const MAX_REQUESTS = 20;
export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export type ShareDoc = {
  _id: string;
  _rev: string;
  /** What it shares: one of these. */
  itemId: string | null;
  briefId: string | null;
  /** Research: the brief's own words come along. */
  withBrief: boolean;
  createdAt: string;
  expiresAt: string;
  openedAt: string | null;
  viewerHash: string | null;
  viewUntil: string | null;
  revokedAt: string | null;
  /** Whether what it shares is still there. */
  exists: boolean;
  /** Newest first. */
  requests: ShareRequest[];
};

export type ShareRequest = {
  _id: string;
  _rev: string;
  viewerHash: string;
  name: string;
  note: string | null;
  askedAt: string;
  status: AccessStatus;
  decidedAt: string | null;
  openedAt: string | null;
  viewUntil: string | null;
};

export const newSecret = () => randomBytes(32).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export const REQUESTS = `"requests": *[_type == "shareRequest" && share._ref == ^._id] | order(askedAt desc){ _id, _rev, viewerHash, name, note, askedAt, status, decidedAt, openedAt, viewUntil }`;
const FIELDS = `_id, _rev, "itemId": item._ref, "briefId": brief._ref, "withBrief": withBrief == true, createdAt, expiresAt, openedAt, viewerHash, viewUntil, revokedAt,
  "exists": defined(item->_id) || defined(brief->_id), ${REQUESTS}`;

export async function findShare(token: string): Promise<ShareDoc | null> {
  if (!TOKEN_RE.test(token)) return null;
  return writeClient.fetch<ShareDoc | null>(`*[_type == "shareLink" && tokenHash == $h][0]{${FIELDS}}`, { h: sha256(token) }, { cache: 'no-store' });
}

export function shareStatus(d: Pick<ShareDoc, 'revokedAt' | 'openedAt' | 'expiresAt' | 'viewUntil'>, now = Date.now()): ShareStatus {
  if (d.revokedAt) return 'revoked';
  if (!d.openedAt) return Date.parse(d.expiresAt) > now ? 'waiting' : 'expired';
  return d.viewUntil && Date.parse(d.viewUntil) > now ? 'open' : 'ended';
}

const matches = (secret: string | undefined, hash: string | null) => {
  if (!secret || !hash) return false;
  const a = Buffer.from(sha256(secret), 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
};
const later = (iso: string | null, now: number) => Boolean(iso && Date.parse(iso) > now);
/** Approved and waiting for them to come back, for as long as an unopened link would. */
const unused = (r: ShareRequest, now: number) =>
  r.status === 'approved' && !r.openedAt && Boolean(r.decidedAt) && Date.parse(r.decidedAt!) + UNOPENED_DAYS * 86400_000 > now;

export type Access = {
  /** When this browser's viewing ends; null when it can't see it now. */
  until: string | null;
  /** It has seen it before. */
  before: boolean;
  /** Approved time it hasn't started. */
  ready: ShareRequest | null;
  /** The last thing it asked. */
  asked: ShareRequest | null;
};

/** What the browser holding this secret may do with the link. */
export function accessOf(d: ShareDoc, secret: string | undefined, now = Date.now()): Access {
  if (d.revokedAt) return { until: null, before: false, ready: null, asked: null };
  const mine = d.requests.filter((r) => matches(secret, r.viewerHash));
  const first = matches(secret, d.viewerHash);
  const ends = [first ? d.viewUntil : null, ...mine.map((r) => (r.status === 'approved' ? r.viewUntil : null))].filter((t) => later(t, now)).sort();
  return {
    until: ends[ends.length - 1] ?? null,
    before: first || mine.some((r) => r.openedAt),
    ready: mine.find((r) => unused(r, now)) ?? null,
    asked: mine[0] ?? null,
  };
}

export const canView = (d: ShareDoc, secret: string | undefined) => accessOf(d, secret).until !== null;

/** Someone can see it now, or could by pressing View: there's something to revoke. */
export function isLive(d: Pick<ShareDoc, 'revokedAt' | 'openedAt' | 'expiresAt' | 'viewUntil' | 'requests'>, now = Date.now()) {
  if (d.revokedAt) return false;
  return ['waiting', 'open'].includes(shareStatus(d, now)) || d.requests.some((r) => r.status === 'pending' || unused(r, now) || (r.status === 'approved' && later(r.viewUntil, now)));
}

/** Whether this browser may ask: not while a request waits, is approved and unused, or was declined. */
export function canAsk(d: ShareDoc, secret: string | undefined): boolean {
  if (!d.exists || ['revoked', 'waiting'].includes(shareStatus(d))) return false;
  const { asked, ready } = accessOf(d, secret);
  return !ready && (!asked || asked.status === 'approved') && d.requests.length < MAX_REQUESTS && d.requests.filter((r) => r.status === 'pending').length < MAX_PENDING;
}

export async function askForAccess(d: ShareDoc, secret: string, name: string, note: string | null): Promise<boolean> {
  if (!canAsk(d, secret)) return false;
  const viewerHash = sha256(secret);
  const nth = d.requests.filter((r) => r.viewerHash === viewerHash).length;
  try {
    // The id follows from who's asking and how often they have, so pressing twice asks once.
    await writeClient.createIfNotExists({
      _id: `shareRequest-${sha256(`${d._id}:${viewerHash}:${nth}`).slice(0, 32)}`,
      _type: 'shareRequest',
      share: { _type: 'reference', _ref: d._id, _weak: true },
      viewerHash,
      name,
      ...(note ? { note } : {}),
      askedAt: new Date().toISOString(),
      status: 'pending',
    });
    return true;
  } catch (e) {
    console.error('share request', e);
    return false;
  }
}

/** Start approved time, for the browser it was approved for. Pressing twice starts it once. */
export async function openApproved(r: ShareRequest): Promise<void> {
  const now = new Date();
  await writeClient
    .patch(r._id)
    .ifRevisionId(r._rev)
    .set({ openedAt: now.toISOString(), viewUntil: new Date(now.getTime() + VIEW_HOURS * 3600_000).toISOString() })
    .commit()
    .catch(() => {});
}

// ── The owner's side ──
const PENDING = `_type == "shareRequest" && status == "pending" && defined(share->_id) && !defined(share->revokedAt) && (defined(share->item->_id) || defined(share->brief->_id))`;

export async function getPendingAccess(): Promise<PendingAccess[]> {
  const rows = await writeClient.fetch<
    { _id: string; name: string; note: string | null; askedAt: string; itemId: string | null; itemTitle: string | null; briefId: string | null; briefTitle: string | null; sameBrowser: boolean }[]
  >(
    `*[${PENDING}] | order(askedAt desc){ _id, name, note, askedAt, "itemId": share->item._ref, "itemTitle": coalesce(share->item->fileName, share->item->url),
      "briefId": share->brief._ref, "briefTitle": share->brief->title, "sameBrowser": viewerHash == share->viewerHash }`,
    {},
    { cache: 'no-store' },
  );
  return rows.map((r) => ({
    id: r._id,
    name: r.name,
    note: r.note || null,
    askedAt: r.askedAt,
    title: (r.briefId ? r.briefTitle : r.itemTitle?.replace(/\.[a-z0-9]{2,5}$/i, '')) || 'Untitled',
    href: r.briefId ? `/research?b=${encodeURIComponent(r.briefId)}` : `/elements/${r.itemId}`,
    sameBrowser: r.sameBrowser === true,
  }));
}

export async function getAccessCount(): Promise<AccessCount> {
  return writeClient.fetch<AccessCount>(`{ "count": count(*[${PENDING}]), "latest": *[${PENDING}] | order(askedAt desc)[0].askedAt }`, {}, { cache: 'no-store' });
}

/** Approve or decline. False when it's gone or already answered. */
export async function answerAccess(id: string, approve: boolean): Promise<boolean> {
  const r = await writeClient.fetch<{ _rev: string } | null>(`*[_id == $id && ${PENDING}][0]{ _rev }`, { id }, { cache: 'no-store' });
  if (!r) return false;
  try {
    await writeClient.patch(id).ifRevisionId(r._rev).set({ status: approve ? 'approved' : 'declined', decidedAt: new Date().toISOString() }).commit();
    return true;
  } catch (e) {
    if ((e as { statusCode?: number }).statusCode === 409) return false;
    throw e;
  }
}

/**
 * Claim a waiting link for a new viewer. Only one claim can win: the write is tied to
 * the revision that was read, so two people pressing View at once can't both get in.
 */
export async function claimShare(d: ShareDoc): Promise<{ secret: string; viewUntil: string } | null> {
  if (shareStatus(d) !== 'waiting') return null;
  const secret = newSecret();
  const now = new Date();
  const viewUntil = new Date(now.getTime() + VIEW_HOURS * 3600_000).toISOString();
  try {
    await writeClient
      .patch(d._id)
      .ifRevisionId(d._rev)
      .set({ openedAt: now.toISOString(), viewerHash: sha256(secret), viewUntil })
      .commit();
    return { secret, viewUntil };
  } catch {
    return null;
  }
}

export type SharedItem = {
  title: string;
  fileType: string;
  url: string | null;
  caption: string | null;
  creator: { name: string | null; handle: string | null; url: string | null } | null;
  /** Asset file names (as in /media/{images|files}/<file>) this link may serve. */
  image: SharedImage | null;
  file: string | null;
};

export const imageFile = (ref?: string | null): SharedImage | null => {
  const m = ref?.match(/^image-([A-Za-z0-9]+)-(\d+)x(\d+)-([a-z0-9]+)$/);
  return m ? { file: `${m[1]}-${m[2]}x${m[3]}.${m[4]}`, aspect: Number(m[2]) / Number(m[3]) } : null;
};
const fileFile = (ref?: string | null) => {
  const m = ref?.match(/^file-([A-Za-z0-9]+)-([a-z0-9]+)$/);
  return m ? `${m[1]}.${m[2]}` : null;
};

/** What a share shows: the item itself, never its notes, filing or Claude's note. */
export async function sharedItem(itemId: string): Promise<SharedItem | null> {
  const r = await writeClient.fetch<{
    fileName?: string;
    url?: string;
    caption?: string;
    fileType?: string;
    creator?: { name?: string; handle?: string; url?: string };
    imageRef?: string;
    thumbRef?: string;
    fileRef?: string;
  } | null>(
    `*[_type == "elements" && _id == $id][0]{ fileName, url, caption, fileType, "creator": creator{ name, handle, url },
      "imageRef": image.asset._ref, "thumbRef": thumbnail.asset._ref, "fileRef": file.asset._ref }`,
    { id: itemId },
    { cache: 'no-store' },
  );
  if (!r) return null;
  let host: string | null = null;
  try {
    host = r.url ? new URL(r.url).hostname.replace(/^www\./, '') : null;
  } catch {}
  const title = r.fileName?.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/^copy_/, '').trim() || host || r.caption || 'Untitled';
  const c = r.creator;
  return {
    title,
    fileType: String(r.fileType || '').toLowerCase(),
    url: r.url || null,
    caption: r.caption || null,
    creator: c && (c.name || c.handle || c.url) ? { name: c.name || null, handle: c.handle || null, url: c.url || null } : null,
    image: imageFile(r.imageRef) ?? imageFile(r.thumbRef),
    file: fileFile(r.fileRef),
  };
}

/** The asset files a link may serve, by kind. */
export function allowedFiles(item: SharedItem) {
  return { images: new Set(item.image ? [item.image.file] : []), files: new Set(item.file ? [item.file] : []) };
}
