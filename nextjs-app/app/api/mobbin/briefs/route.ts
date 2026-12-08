import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { uuid } from '@sanity/uuid';
import Anthropic from '@anthropic-ai/sdk';
import { getSession } from '@/app/lib/auth/server';
import { planBrief, PlanRefusedError } from '@/app/lib/mobbin-plan';
import { getRecentFeedback } from '@/app/lib/research-feedback';
import { RESEARCH_SOURCES, type ResearchSource } from '@/app/lib/mobbin-types';
import { writeClient } from '@/sanity/lib/write-client';
import { newKey, searchItem } from './shared';

export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * POST { brief, platform: 'ios' | 'web' | 'any', sources?: ('mobbin' | 'arena')[] } → Claude plans the
 * searches. Mobbin ones wait for the scheduled task; the client then starts the Are.na ones.
 */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'Claude is not configured' }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  const brief = typeof body.brief === 'string' ? body.brief.trim().slice(0, 4000) : '';
  const platform = body.platform === 'ios' || body.platform === 'web' ? body.platform : 'any';
  if (brief.length < 3) return NextResponse.json({ error: 'Describe what you are looking for' }, { status: 400 });
  const asked: ResearchSource[] = Array.isArray(body.sources) ? RESEARCH_SOURCES.filter((s) => body.sources.includes(s)) : [];
  const sources: ResearchSource[] = asked.length ? asked : ['mobbin', 'arena'];
  if (sources.includes('arena') && !process.env.ARENA_ACCESS_TOKEN && !sources.includes('mobbin')) {
    return NextResponse.json({ error: 'Are.na is not connected yet (ARENA_ACCESS_TOKEN)' }, { status: 503 });
  }
  // Without a token, Are.na quietly drops out rather than failing the brief.
  const usable = process.env.ARENA_ACCESS_TOKEN ? sources : sources.filter((s) => s !== 'arena');

  let plan;
  try {
    plan = await planBrief(brief, platform, undefined, { sources: usable, feedback: await getRecentFeedback().catch(() => []) });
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
    sources: usable,
    pinned: false,
    requestedAt: now,
    searches: plan.searches.map((s) => searchItem(newKey(), s, now)),
    results: [],
  });
  revalidateTag('mobbin');
  return NextResponse.json({ id });
}
