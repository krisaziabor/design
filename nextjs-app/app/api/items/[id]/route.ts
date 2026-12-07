import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getSession } from '@/app/lib/auth/server';
import { refArray } from '@/app/lib/ingest/refs';
import { getTaxonomy } from '@/app/lib/ingest/taxonomy';
import { fetchMetadata, type IngestMetadata } from '@/app/lib/ingest/metadata';
import { unlinkAndDelete, UnlinkError } from '@/app/lib/ingest/unlink';
import { RESOURCE_GROUPS } from '@/app/lib/library-types';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

const ID_RE = /^[A-Za-z0-9._-]{1,128}$/;

/** GET an item's notes (stored as `comments` on the element), newest first. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!ID_RE.test(id)) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const doc = await writeClient.fetch<{ notes: { key: string; text: string; at: string | null }[] } | null>(
    `*[_type == "elements" && _id == $id][0]{ "notes": coalesce(comments[defined(text)]{ "key": _key, text, "at": dateAdded }, []) }`,
    { id },
  );
  if (!doc) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const notes = [...doc.notes].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  return NextResponse.json({ notes }, { headers: { 'Cache-Control': 'no-store' } });
}

/**
 * PATCH an item's filing: { typeId?, collectionIds?, section?, resourceGroup?, title?, url? }
 * A new `url` (the source link) is fetched for its metadata: the description fills an
 * empty caption, and the rest comes back so the client can offer the title.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!ID_RE.test(id) || id.startsWith('drafts.')) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const body = await req.json().catch(() => ({}));

  const existing = await writeClient.fetch<{ _id: string; section?: string; caption?: string } | null>(
    `*[_type == "elements" && _id == $id][0]{ _id, section, caption }`,
    { id },
  );
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const { types, collections } = await getTaxonomy();
  const set: Record<string, unknown> = { dateUpdated: new Date().toISOString() };
  const unset: string[] = [];

  if ('section' in body) {
    set.section = body.section === 'resources' ? 'resources' : 'library';
  }
  const section = (set.section as string | undefined) ?? existing.section ?? 'library';

  if ('typeId' in body) {
    const t = types.find((x) => x.id === body.typeId);
    if (t) set.libraryType = { _type: 'reference', _ref: t.id };
    else if (body.typeId === null) unset.push('libraryType');
    else return NextResponse.json({ error: 'Unknown type' }, { status: 400 });
  }
  if ('resourceGroup' in body) {
    if (RESOURCE_GROUPS.includes(body.resourceGroup)) set.resourceGroup = body.resourceGroup;
    else if (body.resourceGroup === null) unset.push('resourceGroup');
    else return NextResponse.json({ error: 'Unknown group' }, { status: 400 });
  }
  if (section === 'library' && set.section) unset.push('resourceGroup');
  if (Array.isArray(body.collectionIds)) {
    const ids = [...new Set<string>(body.collectionIds)].filter((cid) => collections.some((c) => c.id === cid));
    set.collections = refArray(ids);
  }
  if (typeof body.title === 'string' && body.title.trim()) {
    set.fileName = body.title.trim().slice(0, 200);
  }

  let metadata: Pick<IngestMetadata, 'title' | 'description' | 'siteName' | 'author'> | null = null;
  if (typeof body.url === 'string') {
    const raw = body.url.trim();
    if (!raw) unset.push('url');
    else {
      let parsed: URL;
      try {
        parsed = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
      } catch {
        return NextResponse.json({ error: 'That isn’t a link' }, { status: 400 });
      }
      if (!/^https?:$/.test(parsed.protocol) || raw.length > 2000) {
        return NextResponse.json({ error: 'Links must start with http or https' }, { status: 400 });
      }
      set.url = parsed.toString();
      try {
        const m = await fetchMetadata(parsed.toString());
        metadata = { title: m.title, description: m.description, siteName: m.siteName, author: m.author };
        if (!existing.caption?.trim() && m.description) set.caption = m.description.slice(0, 500);
      } catch {
        // The link is saved either way; some sites just won't describe themselves.
      }
    }
  }

  try {
    let patch = writeClient.patch(id).set(set);
    const toUnset = [...new Set(unset)].filter((k) => !(k in set));
    if (toUnset.length) patch = patch.unset(toUnset);
    await patch.commit();
    revalidateTag('library');
    return NextResponse.json({ ok: true, url: set.url ?? null, metadata });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not save' }, { status: 500 });
  }
}

/**
 * DELETE an element. Strong references to it (a legacy project's inspirations) are
 * removed first so Sanity allows the delete; uploaded assets are kept.
 */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!ID_RE.test(id) || id.startsWith('drafts.')) return NextResponse.json({ error: 'Bad id' }, { status: 400 });

  const existing = await writeClient.fetch<{ _id: string } | null>(`*[_type == "elements" && _id == $id][0]{ _id }`, { id });
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  try {
    await unlinkAndDelete(id, { project: [`inspirations[_ref == "${id}"]`] });
    revalidateTag('library');
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not delete' }, { status: e instanceof UnlinkError ? 409 : 500 });
  }
}
