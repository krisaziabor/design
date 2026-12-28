import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/server';
import { runSiteSearches } from '@/app/lib/research-run';
import { BRIEF_ID_RE } from '@/app/api/mobbin/briefs/shared';

export const runtime = 'nodejs';
// A few searches at a time, each some requests to the source, a Claude review and some uploads.
export const maxDuration = 300;

/** POST { briefId } → runs that brief's queued library, Are.na and museum searches. The page calls this when it sees some waiting. */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'Claude is not configured' }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  if (typeof body.briefId !== 'string' || !BRIEF_ID_RE.test(body.briefId)) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const out = await runSiteSearches(body.briefId);
  return NextResponse.json(out);
}
