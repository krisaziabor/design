import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getSession } from '@/app/lib/auth/server';
import { SIGNIN_MAX, signinBlock } from '@/app/lib/signin-designs';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

const ID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const WHY = {
  missing: [404, 'That item is gone'],
  gs: [409, 'GS items can’t be shown on the sign-in page'],
  picture: [409, 'It has no picture to show'],
  full: [409, `The sign-in page is full (${SIGNIN_MAX}). Take one off first`],
} as const;

/** PATCH { id, show } → show an item on the public sign-in page, or take it off. */
export async function PATCH(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id, show } = await req.json().catch(() => ({}));
  if (typeof id !== 'string' || !ID_RE.test(id) || id.startsWith('drafts.') || typeof show !== 'boolean') {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  try {
    if (show) {
      const block = await signinBlock(id);
      if (block) return NextResponse.json({ error: WHY[block][1] }, { status: WHY[block][0] });
      await writeClient.patch(id).set({ onSignIn: true }).commit();
    } else {
      await writeClient.patch(id).unset(['onSignIn']).commit();
    }
  } catch (e) {
    console.error('sign-in designs', e);
    return NextResponse.json({ error: 'Couldn’t change the sign-in page' }, { status: 500 });
  }
  revalidateTag('library');
  return NextResponse.json({ ok: true });
}
