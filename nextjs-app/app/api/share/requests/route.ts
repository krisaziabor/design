import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/server';
import { answerAccess, getPendingAccess } from '@/app/lib/share';

export const runtime = 'nodejs';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

/** GET → people asking to see something shared, newest first. */
export async function GET() {
  if (!(await getSession())) return unauthorized();
  return NextResponse.json({ requests: await getPendingAccess() }, { headers: { 'Cache-Control': 'no-store' } });
}

/** PATCH { id, approve } → approve (another 24 hours, from when they next press View) or decline. */
export async function PATCH(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const { id, approve } = await req.json().catch(() => ({}));
  if (typeof id !== 'string' || !/^shareRequest-[a-f0-9]{32}$/.test(id) || typeof approve !== 'boolean') {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  if (!(await answerAccess(id, approve))) return NextResponse.json({ error: 'That request was already answered, or its link is gone' }, { status: 409 });
  return NextResponse.json({ ok: true });
}
