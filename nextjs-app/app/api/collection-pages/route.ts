import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getSession } from '@/app/lib/auth/server';
import { isCollectionLayout, MAX_FOOTER } from '@/app/lib/collection-page';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

/** PATCH { layout?, footer? } → what every collection page shares. */
export async function PATCH(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const set: Record<string, string> = {};
  if (isCollectionLayout(body.layout)) set.layout = body.layout;
  if (typeof body.footer === 'string') set.footer = body.footer.trim().slice(0, MAX_FOOTER);
  if (!Object.keys(set).length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
  await writeClient.createIfNotExists({ _id: 'collectionPages', _type: 'collectionPages' });
  await writeClient.patch('collectionPages').set(set).commit();
  revalidateTag('library');
  return NextResponse.json({ ok: true });
}
