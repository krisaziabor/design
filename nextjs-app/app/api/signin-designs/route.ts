import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getSession } from '@/app/lib/auth/server';
import { SIGNIN_MAX, signinBlock } from '@/app/lib/signin-designs';
import { COLUMNS } from '@/app/signin/wall-layout';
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
      await writeClient.patch(id).unset(['onSignIn', 'signInPlace']).commit();
    }
  } catch (e) {
    console.error('sign-in designs', e);
    return NextResponse.json({ error: 'Couldn’t change the sign-in page' }, { status: 500 });
  }
  revalidateTag('library');
  return NextResponse.json({ ok: true });
}

/** PUT { columns: string[][] } → where each design sits on the wall: its column, then its place down it. */
export async function PUT(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { columns } = await req.json().catch(() => ({}));
  const ids: unknown[] = Array.isArray(columns) && columns.length <= COLUMNS && columns.every(Array.isArray) ? columns.flat() : [];
  if (
    !ids.length ||
    ids.length > SIGNIN_MAX ||
    new Set(ids).size !== ids.length ||
    !ids.every((id) => typeof id === 'string' && ID_RE.test(id) && !id.startsWith('drafts.'))
  ) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  try {
    // One taken off the page meanwhile is left alone.
    const chosen = new Set(await writeClient.fetch<string[]>(`*[_type == "elements" && _id in $ids && onSignIn == true]._id`, { ids }));
    const tx = writeClient.transaction();
    (columns as string[][]).forEach((col, column) =>
      col.filter((id) => chosen.has(id)).forEach((id, row) => tx.patch(id, (p) => p.set({ signInPlace: { column, row } }))),
    );
    if (chosen.size) await tx.commit();
  } catch (e) {
    console.error('sign-in arrangement', e);
    return NextResponse.json({ error: 'Couldn’t save the arrangement' }, { status: 500 });
  }
  revalidateTag('library');
  return NextResponse.json({ ok: true });
}
