import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/server';
import { newSecret, sha256, shareStatus, UNOPENED_DAYS } from '@/app/lib/share';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

const ID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

type Row = { _id: string; createdAt: string; expiresAt: string; openedAt: string | null; viewUntil: string | null; revokedAt: string | null };
const shape = (r: Row) => ({
  id: r._id,
  createdAt: r.createdAt,
  expiresAt: r.expiresAt,
  openedAt: r.openedAt,
  viewUntil: r.viewUntil,
  status: shareStatus(r),
});

/** GET ?itemId= → the item's share links, newest first (status only; links are shown once). */
export async function GET(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const itemId = req.nextUrl.searchParams.get('itemId') ?? '';
  if (!ID_RE.test(itemId)) return bad('Bad item');
  const rows = await writeClient.fetch<Row[]>(
    `*[_type == "shareLink" && item._ref == $id] | order(createdAt desc)[0...20]{ _id, createdAt, expiresAt, openedAt, viewUntil, revokedAt }`,
    { id: itemId },
    { cache: 'no-store' },
  );
  return NextResponse.json({ links: rows.map(shape) }, { headers: { 'Cache-Control': 'no-store' } });
}

/** POST { itemId } → a new one-time link. The URL is returned this once and never stored. */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const itemId = String(body.itemId ?? '');
  if (!ID_RE.test(itemId)) return bad('Bad item');
  const exists = await writeClient.fetch<string | null>(`*[_type == "elements" && _id == $id][0]._id`, { id: itemId });
  if (!exists) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const token = newSecret();
  const now = new Date();
  const doc = {
    _id: `shareLink-${crypto.randomUUID()}`,
    _type: 'shareLink',
    item: { _type: 'reference', _ref: itemId, _weak: true },
    tokenHash: sha256(token),
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + UNOPENED_DAYS * 86400_000).toISOString(),
  };
  await writeClient.create(doc);
  return NextResponse.json({
    url: `${req.nextUrl.origin}/s/${token}`,
    link: shape({ ...doc, openedAt: null, viewUntil: null, revokedAt: null }),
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
