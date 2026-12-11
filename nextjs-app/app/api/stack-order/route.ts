import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getSession } from '@/app/lib/auth/server';
import { sourceKey } from '@/app/lib/source-group';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

const ID_RE = /^[A-Za-z0-9._-]{1,128}$/;

/**
 * POST { ids } → arrange a stack: the items saved from one source, in the order given.
 * The first becomes the cover. Every id must share the same source.
 */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const ids: string[] = Array.isArray(body.ids) ? [...new Set<string>(body.ids.filter((x: unknown) => typeof x === 'string'))] : [];
  if (ids.length < 2 || ids.length > 200 || !ids.every((id) => ID_RE.test(id) && !id.startsWith('drafts.'))) {
    return NextResponse.json({ error: 'Send the stack’s items in order' }, { status: 400 });
  }
  const docs = await writeClient.fetch<{ _id: string; url: string | null }[]>(`*[_type == "elements" && _id in $ids]{ _id, url }`, { ids });
  if (docs.length !== ids.length) return NextResponse.json({ error: 'Some of those items are gone' }, { status: 404 });
  const keys = new Set(docs.map((d) => sourceKey(d.url)));
  if (keys.size !== 1 || keys.has(null)) return NextResponse.json({ error: 'Those items aren’t from the same source' }, { status: 400 });

  const tx = writeClient.transaction();
  ids.forEach((id, i) => tx.patch(id, (p) => p.set({ stackOrder: i })));
  try {
    await tx.commit();
  } catch (e) {
    console.error('stack order', e);
    return NextResponse.json({ error: 'Couldn’t save the order' }, { status: 500 });
  }
  revalidateTag('library');
  return NextResponse.json({ ok: true });
}
