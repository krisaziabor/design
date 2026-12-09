import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getSession } from '@/app/lib/auth/server';
import { refArray } from '@/app/lib/ingest/refs';
import { getTaxonomy } from '@/app/lib/ingest/taxonomy';
import { fetchMetadata, type IngestMetadata } from '@/app/lib/ingest/metadata';
import { unlinkAndDelete, UnlinkError } from '@/app/lib/ingest/unlink';
import { RESOURCE_GROUPS } from '@/app/lib/library-types';
import { writeClient } from '@/sanity/lib/write-client';
import { sanitizeCreator } from '@/app/lib/creator';
import { imageRefToUrl, type Note } from '@/app/lib/notes';

export const runtime = 'nodejs';

const ID_RE = /^[A-Za-z0-9._-]{1,128}$/;

/** GET an item's notes (stored as `comments` on the element), newest first. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!ID_RE.test(id)) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const doc = await writeClient.fetch<{ notes: (Omit<Note, 'snapshot'> & { snapshot: string | null })[] } | null>(
    `*[_type == "elements" && _id == $id][0]{ "notes": coalesce(comments[defined(text) || defined(region) || count(colors) > 0 || defined(end)]{
      "key": _key, "text": coalesce(text, ""), "at": dateAdded, "region": region{ x, y, w, h }, "time": time, "end": end,
      "colors": coalesce(colors, []), "snapshot": snapshot.asset._ref
    }, []) }`,
    { id },
  );
  if (!doc) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const notes: Note[] = doc.notes
    .map((n) => ({ ...n, region: n.region ?? null, time: n.time ?? null, end: n.end ?? null, snapshot: imageRefToUrl(n.snapshot) }))
    .sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  return NextResponse.json({ notes }, { headers: { 'Cache-Control': 'no-store' } });
}

/**
 * PATCH an item's filing: { typeId?, collectionIds?, section?, resourceGroup?, title?, url?, links?, creator? }
 * A new `url` (the source link) is fetched for its metadata: the description fills an
 * empty caption, the creator fills an empty creator, and the rest comes back so the
 * client can offer the title. `creator: null` clears it.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!ID_RE.test(id) || id.startsWith('drafts.')) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const body = await req.json().catch(() => ({}));

  const existing = await writeClient.fetch<{ _id: string; section?: string; caption?: string; hasCreator?: boolean } | null>(
    `*[_type == "elements" && _id == $id][0]{ _id, section, caption, "hasCreator": defined(creator) }`,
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

  if (Array.isArray(body.links)) {
    const links: string[] = [];
    for (const raw of body.links) {
      if (typeof raw !== 'string' || !raw.trim()) continue;
      const t = raw.trim();
      let parsed: URL;
      try {
        parsed = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
      } catch {
        return NextResponse.json({ error: `“${t.slice(0, 60)}” isn’t a link` }, { status: 400 });
      }
      if (!/^https?:$/.test(parsed.protocol) || t.length > 2000) {
        return NextResponse.json({ error: 'Links must start with http or https' }, { status: 400 });
      }
      if (!links.includes(parsed.toString())) links.push(parsed.toString());
    }
    if (links.length > 12) return NextResponse.json({ error: 'Up to 12 links' }, { status: 400 });
    if (links.length) set.links = links;
    else unset.push('links');
  }

  if ('creator' in body) {
    const c = sanitizeCreator(body.creator);
    if (c) set.creator = { _type: 'creator', ...c };
    else unset.push('creator');
  }

  let metadata: Pick<IngestMetadata, 'title' | 'description' | 'siteName' | 'author' | 'creator'> | null = null;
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
        metadata = { title: m.title, description: m.description, siteName: m.siteName, author: m.author, creator: m.creator };
        if (!existing.caption?.trim() && m.description) set.caption = m.description.slice(0, 500);
        if (!existing.hasCreator && !('creator' in body) && m.creator) set.creator = { _type: 'creator', ...m.creator };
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
    const creator = (set.creator as Record<string, unknown> | undefined) ?? null;
    return NextResponse.json({
      ok: true,
      url: set.url ?? null,
      links: Array.isArray(body.links) ? (set.links ?? []) : undefined,
      metadata,
      creator: creator ? sanitizeCreator(creator) : unset.includes('creator') ? null : undefined,
    });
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
