import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import Anthropic from '@anthropic-ai/sdk';
import { getSession } from '@/app/lib/auth/server';
import { canDescribe, describeItems, getPendingLooks } from '@/app/lib/looks';
import { LOOKS_AT_ONCE, MAX_FRAMES, type LookAsk } from '@/app/lib/look-types';

export const runtime = 'nodejs';
export const maxDuration = 120;

const NO_STORE = { headers: { 'Cache-Control': 'no-store' } };
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

/** GET → what hasn't been put into words yet, newest first. */
export async function GET() {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!canDescribe()) return NextResponse.json({ pending: [] }, NO_STORE);
  return NextResponse.json({ pending: await getPendingLooks() }, NO_STORE);
}

/** POST { items: [{ id, frames?, cover? }] } → describes up to six and saves it. { done: ids } */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!canDescribe()) return NextResponse.json({ error: 'Claude is not configured' }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  const items: LookAsk[] = (Array.isArray(body.items) ? body.items : [])
    .filter((x: unknown): x is LookAsk => typeof (x as LookAsk)?.id === 'string' && ID_RE.test((x as LookAsk).id))
    .slice(0, LOOKS_AT_ONCE)
    .map((x: LookAsk) => ({ id: x.id, frames: Array.isArray(x.frames) ? x.frames.slice(0, MAX_FRAMES) : undefined, cover: x.cover }));
  if (!items.length) return NextResponse.json({ error: 'Nothing to describe' }, { status: 400 });
  try {
    const out = await describeItems(items);
    revalidateTag('library');
    return NextResponse.json(out);
  } catch (e) {
    console.error('describe', e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
    // Out of credit or a bad key won't fix itself by carrying on; anything else might.
    const stop = e instanceof Anthropic.APIError && [400, 401, 402, 403].includes(e.status ?? 0);
    return NextResponse.json({ error: stop ? 'Claude turned the request down. The API key or its credit may need a look' : 'Claude couldn’t describe those right now', stop }, { status: 502 });
  }
}
