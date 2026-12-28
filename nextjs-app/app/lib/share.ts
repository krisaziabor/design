import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { writeClient } from '@/sanity/lib/write-client';
import type { SharedImage, ShareStatus } from './share-types';

/**
 * One-time share links, to an item or a research page (see share-research.ts). A link is /s/<token>, where the token is 32 random bytes; only
 * its SHA-256 is stored. Visiting the link shows nothing about it until the
 * visitor presses View (so chat link previews can't use it up). That claims the link for
 * the visitor's browser: a second secret goes into a cookie scoped to /s/<token>, its hash
 * onto the link, and for 24 hours that browser (and only it) can see it. Links
 * nobody opens expire after 7 days; any link can be revoked.
 */

export const UNOPENED_DAYS = 7;
export const VIEW_HOURS = 24;
export const VIEWER_COOKIE = 'lib_share';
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
};

export const newSecret = () => randomBytes(32).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

const FIELDS = `_id, _rev, "itemId": item._ref, "briefId": brief._ref, "withBrief": withBrief == true, createdAt, expiresAt, openedAt, viewerHash, viewUntil, revokedAt`;

export async function findShare(token: string): Promise<ShareDoc | null> {
  if (!TOKEN_RE.test(token)) return null;
  return writeClient.fetch<ShareDoc | null>(`*[_type == "shareLink" && tokenHash == $h][0]{${FIELDS}}`, { h: sha256(token) }, { cache: 'no-store' });
}

export function shareStatus(d: Pick<ShareDoc, 'revokedAt' | 'openedAt' | 'expiresAt' | 'viewUntil'>, now = Date.now()): ShareStatus {
  if (d.revokedAt) return 'revoked';
  if (!d.openedAt) return Date.parse(d.expiresAt) > now ? 'waiting' : 'expired';
  return d.viewUntil && Date.parse(d.viewUntil) > now ? 'open' : 'ended';
}

/** This browser claimed the link and its 24 hours aren't up. */
export function canView(d: ShareDoc, cookieSecret: string | undefined) {
  if (shareStatus(d) !== 'open' || !cookieSecret || !d.viewerHash) return false;
  const a = Buffer.from(sha256(cookieSecret), 'hex');
  const b = Buffer.from(d.viewerHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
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
