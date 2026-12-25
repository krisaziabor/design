import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/server';
import { addCaptures, CAPTURE_ID_RE } from '@/app/lib/captures';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** POST { ids } → moves them from Review into the library. Ones with no Type yet are skipped. */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const ids = Array.isArray(body.ids) ? [...new Set<string>(body.ids.filter((x: unknown) => typeof x === 'string' && CAPTURE_ID_RE.test(x)))].slice(0, 50) : [];
  if (!ids.length) return NextResponse.json({ error: 'Nothing to add' }, { status: 400 });
  try {
    return NextResponse.json(await addCaptures(ids));
  } catch (e) {
    console.error('add captures', e);
    return NextResponse.json({ error: 'Couldn’t add everything. What’s left is still in Review' }, { status: 500 });
  }
}
