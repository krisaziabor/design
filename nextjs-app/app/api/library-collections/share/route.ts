import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getSession } from '@/app/lib/auth/server';
import { DOC_ID_RE } from '@/app/lib/ingest/unlink';
import { collectionLink, shareCollection, unshareCollection, type CollectionLink } from '@/app/lib/share-collection';

export const runtime = 'nodejs';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
const missing = () => NextResponse.json({ error: 'Not found' }, { status: 404 });
const answer = (req: NextRequest, l: CollectionLink) =>
  NextResponse.json({ on: l.on, url: l.token && `${req.nextUrl.origin}/s/${l.token}` }, { headers: { 'Cache-Control': 'no-store' } });
const idIn = (x: unknown) => (typeof x === 'string' && DOC_ID_RE.test(x) && !x.startsWith('drafts.') ? x : null);

/** GET ?id= → { on, url }: the collection's link, if it has one. */
export async function GET(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const id = idIn(req.nextUrl.searchParams.get('id'));
  const link = id && (await collectionLink(id));
  return link ? answer(req, link) : missing();
}

/** POST { id } → turns the link on. */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const id = idIn((await req.json().catch(() => ({}))).id);
  const link = id && (await shareCollection(id));
  if (!link) return missing();
  revalidateTag('library');
  return answer(req, link);
}

/** DELETE { id } → turns it off, at once. */
export async function DELETE(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const id = idIn((await req.json().catch(() => ({}))).id);
  if (!id || !(await unshareCollection(id))) return missing();
  revalidateTag('library');
  return NextResponse.json({ on: false, url: null });
}
