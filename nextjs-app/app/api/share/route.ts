import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/server';
import { isLive, newSecret, REQUESTS, sha256, shareStatus, UNOPENED_DAYS, type ShareRequest } from '@/app/lib/share';
import type { AccessRequest } from '@/app/lib/share-types';
import { sharedResearch } from '@/app/lib/share-research';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

const ID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

type Row = { _id: string; createdAt: string; expiresAt: string; openedAt: string | null; viewUntil: string | null; revokedAt: string | null; requests: ShareRequest[] };
const shape = (r: Row) => ({
  id: r._id,
  createdAt: r.createdAt,
  expiresAt: r.expiresAt,
  openedAt: r.openedAt,
  viewUntil: r.viewUntil,
  status: shareStatus(r),
  live: isLive(r),
  requests: r.requests.map((q): AccessRequest => ({ id: q._id, name: q.name, note: q.note || null, askedAt: q.askedAt, status: q.status, openedAt: q.openedAt, viewUntil: q.viewUntil })),
});

/** GET ?itemId= or ?briefId= → its share links, newest first (status only; links are shown once). */
export async function GET(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const id = req.nextUrl.searchParams.get('briefId') ?? req.nextUrl.searchParams.get('itemId') ?? '';
  if (!ID_RE.test(id)) return bad('Bad item');
  const rows = await writeClient.fetch<Row[]>(
    `*[_type == "shareLink" && $id in [item._ref, brief._ref]] | order(createdAt desc)[0...20]{ _id, createdAt, expiresAt, openedAt, viewUntil, revokedAt, ${REQUESTS} }`,
    { id },
    { cache: 'no-store' },
  );
  return NextResponse.json({ links: rows.map(shape) }, { headers: { 'Cache-Control': 'no-store' } });
}

/**
 * POST { itemId } or { briefId, withBrief? } → a new one-time link. The URL is returned this
 * once and never stored.
 */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const briefId = body.briefId ? String(body.briefId) : null;
  const id = briefId ?? String(body.itemId ?? '');
  if (!ID_RE.test(id)) return bad('Bad item');
  if (briefId) {
    const research = await sharedResearch(briefId, false);
    if (!research) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (!research.count) return NextResponse.json({ error: 'There are no results to share yet' }, { status: 409 });
  } else {
    const exists = await writeClient.fetch<string | null>(`*[_type == "elements" && _id == $id][0]._id`, { id });
    if (!exists) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const token = newSecret();
  const now = new Date();
  const subject: Record<string, unknown> = briefId
    ? { brief: { _type: 'reference', _ref: briefId, _weak: true }, withBrief: body.withBrief === true }
    : { item: { _type: 'reference', _ref: id, _weak: true } };
  const doc = {
    _id: `shareLink-${crypto.randomUUID()}`,
    _type: 'shareLink',
    ...subject,
    tokenHash: sha256(token),
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + UNOPENED_DAYS * 86400_000).toISOString(),
  };
  await writeClient.create(doc);
  return NextResponse.json({
    url: `${req.nextUrl.origin}/s/${token}`,
    link: shape({ ...doc, openedAt: null, viewUntil: null, revokedAt: null, requests: [] }),
  });
}

/** DELETE { id } → revoke: the link stops working at once, even mid-view. */
export async function DELETE(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const id = String(body.id ?? '');
  if (!/^shareLink-[a-f0-9-]{36}$/.test(id)) return bad('Bad link');
  await writeClient.patch(id).set({ revokedAt: new Date().toISOString() }).commit();
  return NextResponse.json({ ok: true });
}
