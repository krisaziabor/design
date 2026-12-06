import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getSession } from '@/app/lib/auth/server';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/** POST { name, description?, kind? } → creates a Collection (or returns the existing one). */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '';
  const slug = slugify(name);
  if (!name || !slug) return NextResponse.json({ error: 'A name is required' }, { status: 400 });
  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 300) : '';
  const kind = body.kind === 'project' ? 'project' : 'theme';

  const existing = await writeClient.fetch<{ _id: string } | null>(
    `*[_type == "collection" && slug.current == $slug][0]{ _id }`,
    { slug },
  );
  const id = existing?._id ?? `collection-${slug}`;
  if (!existing) {
    await writeClient.createIfNotExists({
      _id: id,
      _type: 'collection',
      name,
      slug: { _type: 'slug', current: slug },
      kind,
      ...(description ? { description } : {}),
    });
    revalidateTag('library');
  }
  return NextResponse.json({ collection: { id, slug, name, description: description || null, kind, count: 0 } });
}

/** PATCH { id, name?, description? } → edits a Collection. */
export async function PATCH(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (typeof body.id !== 'string' || !/^collection-[a-z0-9-]+$/.test(body.id)) {
    return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  }
  const set: Record<string, string> = {};
  if (typeof body.name === 'string' && body.name.trim()) set.name = body.name.trim().slice(0, 60);
  if (typeof body.description === 'string') set.description = body.description.trim().slice(0, 300);
  if (!Object.keys(set).length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
  await writeClient.patch(body.id).set(set).commit();
  revalidateTag('library');
  return NextResponse.json({ ok: true });
}
