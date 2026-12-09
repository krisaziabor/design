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
import { noteBrief, type NoteRegion } from '@/app/lib/notes';
import { dataset, projectId } from '@/sanity/lib/api';

const ID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const KEY_RE = /^[A-Za-z0-9_-]{1,64}$/;
/** Notes one brief can start from. */
const MAX_NOTES = 5;

/** A Sanity image ref as a JPEG (at most 1200px wide), base64, for Claude to look at. */
async function imageForClaude(ref: string | null | undefined) {
  const m = ref?.match(/^image-([A-Za-z0-9]+)-(\d+x\d+)-([a-z0-9]+)$/);
  if (!m) return null;
  const res = await fetch(`https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}.${m[3]}?w=1200&fit=max&fm=jpg&q=85`);
  if (!res.ok) return null;
  return { data: Buffer.from(await res.arrayBuffer()).toString('base64'), mediaType: 'image/jpeg' as const };
}

/** The note a brief starts from: the brief text it becomes, and the picture(s) to show Claude. */
async function loadNote(input: { itemId?: unknown; key?: unknown }) {
  const itemId = String(input.itemId ?? '');
  const key = String(input.key ?? '');
  if (!ID_RE.test(itemId) || !KEY_RE.test(key)) return null;
  const doc = await writeClient.fetch<{
    title: string;
    type: string | null;
    image: string | null;
    isVideo: boolean;
    note: { text: string | null; region: NoteRegion | null; time: number | null; end: number | null; colors: string[] | null; snapshot: string | null } | null;
  } | null>(
    `*[_type == "elements" && _id == $itemId][0]{
      "title": coalesce(fileName, url, "Untitled"), "type": libraryType->name,
      "image": coalesce(image.asset._ref, thumbnail.asset._ref),
      "isVideo": lower(fileType) in ["mp4", "mov", "webm", "youtube"],
      "note": comments[_key == $key][0]{ text, region{ x, y, w, h }, time, end, colors, "snapshot": snapshot.asset._ref }
    }`,
    { itemId, key },
  );
  if (!doc?.note) return null;
  const n = doc.note;
  const title = doc.title.replace(/\.[a-z0-9]{2,5}$/i, '');
  const brief = noteBrief(
    { key, text: n.text ?? '', at: null, region: n.region, time: n.time, end: n.end ?? null, colors: n.colors ?? [], snapshot: n.snapshot },
    { id: itemId, title, type: doc.type, isVideo: doc.isVideo },
  ).slice(0, 4000);
  // The marked area if there is one; otherwise the whole item, so Claude sees what the words are about.
  const images = [await imageForClaude(n.snapshot ?? doc.image).catch(() => null)].filter((i): i is NonNullable<typeof i> => Boolean(i));
  return { brief, images };
}

export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * POST { brief?, fromNotes?: { itemId, key }[], platform, sources? } → Claude plans the
 * searches. Mobbin ones wait for the scheduled task; the client then starts the Are.na ones.
 */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'Claude is not configured' }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  // A brief can start from notes on items: their words, areas and colors, with the pictures,
  // plus anything you added before sending.
  const asks: unknown[] = Array.isArray(body.fromNotes) ? body.fromNotes.slice(0, MAX_NOTES) : body.fromNote ? [body.fromNote] : [];
  const notes = await Promise.all(asks.map((n) => loadNote((n ?? {}) as { itemId?: unknown; key?: unknown }).catch(() => null)));
  if (asks.length && notes.some((n) => !n)) return NextResponse.json({ error: asks.length > 1 ? 'One of those notes is gone' : 'That note is gone' }, { status: 404 });
  const fromNotes = notes.filter((n): n is NonNullable<typeof n> => Boolean(n));
  const typed = typeof body.brief === 'string' ? body.brief.trim() : '';
  const brief = (fromNotes.length ? [typed, ...fromNotes.map((n) => n.brief)].filter(Boolean).join('\n\n---\n\n') : typed).slice(0, 6000);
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
    plan = await planBrief(brief, platform, undefined, {
      sources: usable,
      feedback: await getRecentFeedback().catch(() => []),
      images: fromNotes.flatMap((n) => n.images),
    });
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
