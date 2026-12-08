import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { uuid } from '@sanity/uuid';
import { getSession } from '@/app/lib/auth/server';
import { refArray } from '@/app/lib/ingest/refs';
import { getTaxonomy } from '@/app/lib/ingest/taxonomy';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

/**
 * POST { briefId, key } → saves one Mobbin result into the library, reusing its image.
 * Mobbin screens are screens from inside a product, so they file as Interfaces
 * (plus the Mobile collection for iOS); change it from the detail panel if needed.
 */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (typeof body.briefId !== 'string' || typeof body.key !== 'string') {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }
  const q = await writeClient.fetch<{
    title: string;
    result: {
      appName?: string;
      platform?: string;
      mobbinUrl?: string;
      note?: string;
      source?: string;
      sourceUrl?: string;
      imageRef?: string;
      saved?: string;
    } | null;
  } | null>(
    `*[_type == "mobbinBrief" && _id == $id][0]{ title, "result": results[_key == $key][0]{ appName, platform, mobbinUrl, note, source, sourceUrl, "imageRef": image.asset._ref, "saved": savedElement._ref } }`,
    { id: body.briefId, key: body.key },
  );
  if (!q?.result?.imageRef) return NextResponse.json({ error: 'Result not found' }, { status: 404 });
  if (q.result.saved) return NextResponse.json({ id: q.result.saved, existing: true });

  const arena = q.result.source === 'arena';
  const { types, collections } = await getTaxonomy();
  // Are.na finds span every kind of thing, so they're left for you to file.
  const typeId = arena ? null : types.find((t) => t.slug === 'interfaces')?.id ?? null;
  const mobile = q.result.platform === 'ios' ? collections.find((c) => c.slug === 'mobile')?.id : undefined;
  const ext = q.result.imageRef.split('-').pop() ?? 'webp';
  let url: string | undefined;
  try {
    const u = new URL((arena ? q.result.sourceUrl || q.result.mobbinUrl : q.result.mobbinUrl) ?? '');
    if (!arena) u.search = '';
    url = u.toString();
  } catch {}

  const id = uuid();
  const now = new Date().toISOString();
  const appName = q.result.appName || (arena ? 'Are.na find' : 'Mobbin screen');
  await writeClient
    .transaction()
    .create({
      _id: id,
      _type: 'elements',
      fileName: (arena ? appName : `${appName} · ${q.title}`).slice(0, 200),
      fileType: ext,
      eagleId: `${arena ? 'arena' : 'mobbin'}-${id}`,
      ...(url ? { url } : {}),
      ...(q.result.note?.trim() ? { claudeNote: q.result.note.trim().slice(0, 2000) } : {}),
      image: { _type: 'image', asset: { _type: 'reference', _ref: q.result.imageRef } },
      fileUploaded: true,
      section: 'library',
      ...(typeId ? { libraryType: { _type: 'reference', _ref: typeId } } : {}),
      collections: refArray(mobile ? [mobile] : []),
      tags: [arena ? 'arena' : 'mobbin'],
      dateAdded: now,
      dateUpdated: now,
    })
    .patch(body.briefId, (p) =>
      p.set({ [`results[_key=="${body.key.replace(/[^A-Za-z0-9_-]/g, '')}"].savedElement`]: { _type: 'reference', _ref: id, _weak: true } }),
    )
    .commit();

  revalidateTag('library');
  revalidateTag('mobbin');
  return NextResponse.json({ id });
}
