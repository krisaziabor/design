import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getSession } from '@/app/lib/auth/server';
import { DOC_ID_RE, unlinkAndDelete, UnlinkError } from '@/app/lib/ingest/unlink';
import { introToBlocks, MAX_WELCOME, readIntro, readOrder } from '@/app/lib/collection-page';
import { slugify } from '@/app/lib/slugify';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

/** POST { name, description?, kind? } → creates a Collection (or returns the existing one). */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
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
  return NextResponse.json({ collection: { id, slug, name, description: description || null, kind, count: 0, intro: [], order: [], shared: false } });
}

async function exists(id: unknown): Promise<boolean> {
  if (typeof id !== 'string' || !DOC_ID_RE.test(id) || id.startsWith('drafts.')) return false;
  const doc = await writeClient.fetch<{ _id: string } | null>(`*[_type == "collection" && _id == $id][0]{ _id }`, { id });
  return Boolean(doc);
}

/** PATCH { id, name?, description?, kind?, intro?, welcome?, order? } → edits a Collection. `order` is item ids, or null for newest first. The slug stays, so links keep working. */
export async function PATCH(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const body = await req.json().catch(() => ({}));
  if (!(await exists(body.id))) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  if (typeof body.name === 'string' && body.name.trim()) set.name = body.name.trim().slice(0, 60);
  if (typeof body.description === 'string') set.description = body.description.trim().slice(0, 300);
  if (body.kind === 'theme' || body.kind === 'project') set.kind = body.kind;
  if (typeof body.welcome === 'string') set.welcome = body.welcome.trim().slice(0, MAX_WELCOME);
  if (body.intro !== undefined) {
    const intro = readIntro(body.intro);
    if (!intro) return NextResponse.json({ error: 'The introduction is too long to save' }, { status: 400 });
    set.intro = introToBlocks(intro);
  }
  if (body.order === null) unset.push('order');
  else if (body.order !== undefined) {
    const order = readOrder(body.order);
    if (!order) return NextResponse.json({ error: 'That isn’t an order' }, { status: 400 });
    set.order = order;
  }
  if (!Object.keys(set).length && !unset.length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
  await writeClient.patch(body.id as string).set(set).unset(unset).commit();
  revalidateTag('library');
  return NextResponse.json({ ok: true });
}

/** DELETE { id } → removes a Collection; its items stay, just no longer in it. */
export async function DELETE(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const body = await req.json().catch(() => ({}));
  if (!(await exists(body.id))) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const id = body.id as string;
  try {
    const unlinked = await unlinkAndDelete(id, { elements: [`collections[_ref == "${id}"]`] });
    revalidateTag('library');
    return NextResponse.json({ ok: true, unlinked });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not delete' }, { status: e instanceof UnlinkError ? 409 : 500 });
  }
}
