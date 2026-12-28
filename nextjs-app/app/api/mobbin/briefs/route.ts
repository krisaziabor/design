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
import { loadStart } from '@/app/lib/research-notes';

/** Notes and items one brief can start from. */
const MAX_NOTES = 5;

export const runtime = 'nodejs';
export const maxDuration = 120;

/**
 * POST { brief?, fromNotes?: ({ itemId, key } | { itemId, mark? })[], platform, sources?, further? } → Claude
 * plans the searches. Mobbin ones wait for the scheduled task; the client then starts the rest, the library's first.
 * With `further` they follow the reference's traits, each with a leap into another field.
 */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'Claude is not configured' }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  // A brief can start from items: a note on one (`key`), something marked but not saved
  // (`mark`), or the whole thing. Each brings its picture; what you typed goes first.
  const asks: unknown[] = Array.isArray(body.fromNotes) ? body.fromNotes.slice(0, MAX_NOTES) : body.fromNote ? [body.fromNote] : [];
  const notes = await Promise.all(asks.map((n) => loadStart((n ?? {}) as Parameters<typeof loadStart>[0]).catch(() => null)));
  if (asks.length && notes.some((n) => !n)) return NextResponse.json({ error: asks.length > 1 ? 'One of those is no longer in the library' : 'That’s no longer in the library' }, { status: 404 });
  const fromNotes = notes.filter((n): n is NonNullable<typeof n> => Boolean(n));
  const typed = typeof body.brief === 'string' ? body.brief.trim() : '';
  const brief = (fromNotes.length ? [typed, ...fromNotes.map((n) => n.brief)].filter(Boolean).join('\n\n---\n\n') : typed).slice(0, 6000);
  const platform = body.platform === 'ios' || body.platform === 'web' ? body.platform : 'any';
  if (brief.length < 3) return NextResponse.json({ error: 'Describe what to look for' }, { status: 400 });
  const asked: ResearchSource[] = Array.isArray(body.sources) ? RESEARCH_SOURCES.filter((s) => body.sources.includes(s)) : [];
  const further = body.further === true;
  const picked: ResearchSource[] = asked.length ? asked : RESEARCH_SOURCES;
  // Leaps need somewhere to land, so going further always has the museums.
  const sources: ResearchSource[] = further ? RESEARCH_SOURCES.filter((s) => s === 'museum' || picked.includes(s)) : picked;
  if (!process.env.ARENA_ACCESS_TOKEN && sources.every((s) => s === 'arena')) {
    return NextResponse.json({ error: 'Are.na is not connected yet (ARENA_ACCESS_TOKEN)' }, { status: 503 });
  }
  // Without a token, Are.na quietly drops out rather than failing the brief.
  const usable = process.env.ARENA_ACCESS_TOKEN ? sources : sources.filter((s) => s !== 'arena');

  let plan;
  try {
    plan = await planBrief(brief, platform, undefined, {
      sources: usable,
      feedback: await getRecentFeedback().catch(() => []),
      images: fromNotes.flatMap((n) => n.images),
      further,
    });
  } catch (e) {
    if (e instanceof PlanRefusedError) return NextResponse.json({ error: e.message }, { status: 422 });
    if (e instanceof Anthropic.APIError) {
      console.error('mobbin plan', e.status, e.message);
      return NextResponse.json({ error: 'Claude could not plan this right now. Try again.' }, { status: 502 });
    }
    throw e;
  }

  // A marked area isn't saved anywhere else, so its picture is kept with the brief.
  const starts = await Promise.all(
    fromNotes.map(async (n) => {
      const asset = n.snapshot
        ? await writeClient.assets
            .upload('image', n.snapshot.bytes, { filename: `research-${n.itemId}.${n.snapshot.ext}`, contentType: n.snapshot.ext === 'png' ? 'image/png' : 'image/jpeg' })
            .catch((e) => {
              // The brief still runs; looking again later uses the whole item.
              console.error('research snapshot upload', e);
              return null;
            })
        : null;
      return {
        _key: newKey(),
        _type: 'mobbinNote',
        itemId: n.itemId,
        ...(n.key ? { noteKey: n.key } : {}),
        ...(asset ? { snapshot: { _type: 'image', asset: { _type: 'reference', _ref: asset._id } } } : {}),
      };
    }),
  );

  const id = `mobbinBrief-${uuid()}`;
  const now = new Date().toISOString();
  await writeClient.create({
    _id: id,
    _type: 'mobbinBrief',
    title: plan.title,
    brief,
    platform,
    sources: usable,
    // Kept so a later “Go further” can look at the same pictures.
    ...(starts.length ? { fromNotes: starts } : {}),
    pinned: false,
    requestedAt: now,
    searches: plan.searches.map((s) => searchItem(newKey(), s, now)),
    results: [],
  });
  revalidateTag('mobbin');
  return NextResponse.json({ id });
}
