import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getSession } from '@/app/lib/auth/server';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

const ID_RE = /^mobbinQuery-[a-f0-9-]{36}$/;

/** PATCH { pinned?, folderId?, action?: 'more' | 'retry' } */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!ID_RE.test(id)) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const body = await req.json().catch(() => ({}));

  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  if (typeof body.pinned === 'boolean') set.pinned = body.pinned;
  if ('folderId' in body) {
    if (body.folderId === null) unset.push('folder');
    else if (typeof body.folderId === 'string' && /^mobbinFolder-[a-f0-9-]{36}$/.test(body.folderId)) {
      const exists = await writeClient.fetch(`defined(*[_id == $f][0]._id)`, { f: body.folderId });
      if (!exists) return NextResponse.json({ error: 'Unknown folder' }, { status: 400 });
      set.folder = { _type: 'reference', _ref: body.folderId };
    } else return NextResponse.json({ error: 'Bad folder' }, { status: 400 });
  }
  if (body.action === 'more' || body.action === 'retry') {
    set.status = 'queued';
    set.error = '';
    set.requestedAt = new Date().toISOString();
  }
  if (!Object.keys(set).length && !unset.length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });

  let p = writeClient.patch(id);
  if (Object.keys(set).length) p = p.set(set);
  if (unset.length) p = p.unset(unset);
  await p.commit();
  revalidateTag('mobbin');
  return NextResponse.json({ ok: true });
}

/** DELETE → removes the search and the images of results that weren't saved to the library. */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!ID_RE.test(id)) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const doc = await writeClient.fetch<{ refs: (string | null)[] } | null>(`*[_id == $id][0]{ "refs": results[].image.asset._ref }`, { id });
  if (!doc) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  await writeClient.delete(id);
  for (const ref of doc.refs.filter((r): r is string => Boolean(r))) {
    const used = await writeClient.fetch<number>(`count(*[references($ref)])`, { ref });
    if (used === 0) await writeClient.delete(ref).catch(() => {});
  }
  revalidateTag('mobbin');
  return NextResponse.json({ ok: true });
}
