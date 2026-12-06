import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { uuid } from '@sanity/uuid';
import { getSession } from '@/app/lib/auth/server';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

/** POST { query, platform } → queues a Mobbin search (or bumps the same one to the top). */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const query = typeof body.query === 'string' ? body.query.trim().replace(/\s+/g, ' ').slice(0, 300) : '';
  const platform = body.platform === 'ios' ? 'ios' : 'web';
  if (query.length < 2) return NextResponse.json({ error: 'Type what to look for' }, { status: 400 });

  const now = new Date().toISOString();
  const existing = await writeClient.fetch<{ _id: string; status: string } | null>(
    `*[_type == "mobbinQuery" && lower(query) == lower($query) && platform == $platform][0]{ _id, status }`,
    { query, platform },
  );
  if (existing) {
    // Same search again: bring it to the top; re-queue only if it failed.
    await writeClient
      .patch(existing._id)
      .set({ requestedAt: now, ...(existing.status === 'failed' ? { status: 'queued', error: '' } : {}) })
      .commit();
    revalidateTag('mobbin');
    return NextResponse.json({ id: existing._id, existing: true });
  }

  const id = `mobbinQuery-${uuid()}`;
  await writeClient.create({ _id: id, _type: 'mobbinQuery', query, platform, status: 'queued', pinned: false, requestedAt: now, results: [] });
  revalidateTag('mobbin');
  return NextResponse.json({ id });
}
