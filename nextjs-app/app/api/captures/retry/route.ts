import { after, NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/server';
import { CAPTURE_ID_RE, retryFiling, startRetry } from '@/app/lib/captures';

export const runtime = 'nodejs';
/** Filing carries on after answering. Anything it doesn't reach is picked up again from Review. */
export const maxDuration = 120;

/** POST { ids } → has Claude file them again. Only ones it couldn't file, and only the filing: what was copied stays. */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const ids = Array.isArray(body.ids) ? [...new Set<string>(body.ids.filter((x: unknown) => typeof x === 'string' && CAPTURE_ID_RE.test(x)))].slice(0, 50) : [];
  if (!ids.length) return NextResponse.json({ error: 'Nothing to try again' }, { status: 400 });
  try {
    const started = await startRetry(ids);
    if (started.length) after(() => retryFiling(started));
    return NextResponse.json({ started });
  } catch (e) {
    console.error('retry captures', e);
    return NextResponse.json({ error: 'Couldn’t try again' }, { status: 500 });
  }
}
