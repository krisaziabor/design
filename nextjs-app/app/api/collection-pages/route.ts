import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getSession } from '@/app/lib/auth/server';
import { MAX_LETTER } from '@/app/lib/collection-page';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

/** PATCH { letter } → what every shared collection opens with. */
export async function PATCH(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (typeof body.letter !== 'string') return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
  await writeClient.createIfNotExists({ _id: 'collectionPages', _type: 'collectionPages' });
  await writeClient.patch('collectionPages').set({ letter: body.letter.trim().slice(0, MAX_LETTER) }).commit();
  revalidateTag('library');
  return NextResponse.json({ ok: true });
}
