import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getSession } from '@/app/lib/auth/server';
import { DOC_ID_RE, unlinkAndDelete, UnlinkError } from '@/app/lib/ingest/unlink';
import { slugify } from '@/app/lib/slugify';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

/** The definition fields a Type carries (what the Dictionary and hover cards show). */
function fields(body: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  const str = (k: string, max: number) => {
    if (typeof body[k] === 'string') out[k] = (body[k] as string).trim().slice(0, max);
  };
  str('summary', 160);
  str('unit', 120);
  str('verb', 60);
  str('referenceFor', 400);
  if (Array.isArray(body.examples) || typeof body.examples === 'string') {
    const list = Array.isArray(body.examples) ? body.examples : (body.examples as string).split(/[\n,·]/);
    out.examples = list
      .filter((x): x is string => typeof x === 'string')
      .map((x) => x.trim().slice(0, 80))
      .filter(Boolean)
      .slice(0, 12);
  }
  return out;
}

/** POST { name, summary?, unit?, verb?, referenceFor?, examples? } → creates a Type, last in order. */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '';
  const slug = slugify(name);
  if (!name || !slug) return NextResponse.json({ error: 'A name is required' }, { status: 400 });

  const taken = await writeClient.fetch<{ _id: string } | null>(`*[_type == "libraryType" && slug.current == $slug][0]{ _id }`, { slug });
  if (taken) return NextResponse.json({ error: `There’s already a Type called “${name}”` }, { status: 409 });
  const last = await writeClient.fetch<number | null>(`*[_type == "libraryType"] | order(order desc)[0].order`);

  const id = `libraryType-${slug}`;
  await writeClient.createIfNotExists({
    _id: id,
    _type: 'libraryType',
    name,
    slug: { _type: 'slug', current: slug },
    order: (typeof last === 'number' ? last : 0) + 1,
    ...fields(body),
  });
  revalidateTag('library');
  return NextResponse.json({ ok: true, id, slug });
}

async function exists(id: unknown): Promise<boolean> {
  if (typeof id !== 'string' || !DOC_ID_RE.test(id) || id.startsWith('drafts.')) return false;
  const doc = await writeClient.fetch<{ _id: string } | null>(`*[_type == "libraryType" && _id == $id][0]{ _id }`, { id });
  return Boolean(doc);
}

/** PATCH { id, name?, ...definition } → edits a Type. The slug stays, so links keep working. */
export async function PATCH(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const body = await req.json().catch(() => ({}));
  if (!(await exists(body.id))) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const set = fields(body);
  if (typeof body.name === 'string' && body.name.trim()) set.name = body.name.trim().slice(0, 60);
  if (!Object.keys(set).length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
  await writeClient.patch(body.id as string).set(set).commit();
  revalidateTag('library');
  return NextResponse.json({ ok: true });
}

/** DELETE { id } → removes a Type; its items stay, untyped until refiled. */
export async function DELETE(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const body = await req.json().catch(() => ({}));
  if (!(await exists(body.id))) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  try {
    const unlinked = await unlinkAndDelete(body.id as string, { elements: ['libraryType'] });
    revalidateTag('library');
    return NextResponse.json({ ok: true, unlinked });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not delete' }, { status: e instanceof UnlinkError ? 409 : 500 });
  }
}
