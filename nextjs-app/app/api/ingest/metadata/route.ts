import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/server';
import { fetchMetadata, ReadBlockedError } from '@/app/lib/ingest/metadata';
import { UnsafeUrlError } from '@/app/lib/ingest/safe-fetch';

export const runtime = 'nodejs';
export const maxDuration = 30;

/** POST { url } → metadata for a link being added. */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const raw = typeof body.url === 'string' ? body.url.trim() : '';
  if (!raw || raw.length > 2048) return NextResponse.json({ error: 'A link is required' }, { status: 400 });
  const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    return NextResponse.json({ metadata: await fetchMetadata(url) });
  } catch (e) {
    if (e instanceof ReadBlockedError) return NextResponse.json({ error: e.message, blocked: true }, { status: 502 });
    const message = e instanceof UnsafeUrlError ? e.message : 'Could not read that page';
    return NextResponse.json({ error: message }, { status: e instanceof UnsafeUrlError ? 400 : 502 });
  }
}
