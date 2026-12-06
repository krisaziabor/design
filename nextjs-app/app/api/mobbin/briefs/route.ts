import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { uuid } from '@sanity/uuid';
import Anthropic from '@anthropic-ai/sdk';
import { getSession } from '@/app/lib/auth/server';
import { planBrief, PlanRefusedError } from '@/app/lib/mobbin-plan';
import { writeClient } from '@/sanity/lib/write-client';
import { newKey, searchItem } from './shared';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** POST { brief, platform: 'ios' | 'web' | 'any' } → Claude plans the searches; they're queued for the Mac. */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'Claude is not configured' }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  const brief = typeof body.brief === 'string' ? body.brief.trim().slice(0, 4000) : '';
  const platform = body.platform === 'ios' || body.platform === 'web' ? body.platform : 'any';
  if (brief.length < 3) return NextResponse.json({ error: 'Describe what you are looking for' }, { status: 400 });

  let plan;
  try {
    plan = await planBrief(brief, platform);
  } catch (e) {
    if (e instanceof PlanRefusedError) return NextResponse.json({ error: e.message }, { status: 422 });
    if (e instanceof Anthropic.APIError) {
      console.error('mobbin plan', e.status, e.message);
      return NextResponse.json({ error: 'Claude could not plan this right now. Try again.' }, { status: 502 });
    }
    throw e;
  }

  const id = `mobbinBrief-${uuid()}`;
  const now = new Date().toISOString();
  await writeClient.create({
    _id: id,
    _type: 'mobbinBrief',
    title: plan.title,
    brief,
    platform,
    pinned: false,
    requestedAt: now,
    searches: plan.searches.map((s) => searchItem(newKey(), s, now)),
    results: [],
  });
  revalidateTag('mobbin');
  return NextResponse.json({ id });
}
