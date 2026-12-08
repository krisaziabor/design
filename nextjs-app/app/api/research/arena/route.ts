import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/server';
import { arenaConfigured } from '@/app/lib/arena';
import { runArenaSearches } from '@/app/lib/arena-run';
import { BRIEF_ID_RE } from '@/app/api/mobbin/briefs/shared';

export const runtime = 'nodejs';
// A few searches, each a dozen Are.na requests, a Claude review and some uploads.
export const maxDuration = 300;

/** POST { briefId } → runs that brief's queued Are.na searches. The page calls this when it sees some waiting. */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!arenaConfigured()) return NextResponse.json({ error: 'Are.na is not connected yet' }, { status: 503 });
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'Claude is not configured' }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  if (typeof body.briefId !== 'string' || !BRIEF_ID_RE.test(body.briefId)) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const out = await runArenaSearches(body.briefId);
  return NextResponse.json(out);
}
