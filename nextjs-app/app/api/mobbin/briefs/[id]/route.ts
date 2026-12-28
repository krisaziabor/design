import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import Anthropic from '@anthropic-ai/sdk';
import { getSession } from '@/app/lib/auth/server';
import { planBrief, PlanRefusedError } from '@/app/lib/mobbin-plan';
import { getRecentFeedback } from '@/app/lib/research-feedback';
import { notePictures, type StoredStart } from '@/app/lib/research-notes';
import { GO_FURTHER, LOOK_IN_LIBRARY, RESEARCH_SOURCES, sourceOf, type ResearchSource } from '@/app/lib/mobbin-types';
import { writeClient } from '@/sanity/lib/write-client';
import { BRIEF_ID_RE, KEY_RE, newKey, searchItem } from '../shared';

export const runtime = 'nodejs';
export const maxDuration = 120;

type Search = { _key: string; turnKey?: string | null; status?: string; hasResults?: boolean };

/**
 * PATCH, any of:
 *   { pinned }                        pin or unpin
 *   { folderId }                      file in a folder (null to unfile)
 *   { title }                         rename
 *   { action: 'more' | 'retry' }      re-queue every finished search, or only the failed ones (of one turn: turnKey)
 *   { action: 'stop' }                stop every queued or running search (the Mac checks before each step)
 *   { search: { key, action: 'more' | 'retry' | 'remove' } }
 *   { addSearch: { query, platform } }
 *   { feedback: { turnKey, rating: 'good' | 'mixed' | 'poor', text? } }   rate a turn's results
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!BRIEF_ID_RE.test(id)) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const doc = await writeClient.fetch<{ searches: Search[] | null } | null>(
    `*[_type == "mobbinBrief" && _id == $id][0]{ "searches": searches[]{ _key, turnKey, status, "hasResults": count(^.results[searchKey == ^._key]) > 0 } }`,
    { id },
  );
  if (!doc) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const searches = doc.searches ?? [];
  const now = new Date().toISOString();

  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  let insert: Record<string, unknown> | null = null;
  const requeue = (key: string) => {
    set[`searches[_key=="${key}"].status`] = 'queued';
    set[`searches[_key=="${key}"].error`] = '';
    set[`searches[_key=="${key}"].requestedAt`] = now;
    set.requestedAt = now;
    unset.push(`searches[_key=="${key}"].stage`, `searches[_key=="${key}"].found`);
  };

  let feedback: Record<string, unknown> | null = null;
  if (body.feedback) {
    const rating = ['good', 'mixed', 'poor'].includes(body.feedback.rating) ? body.feedback.rating : null;
    if (!rating) return NextResponse.json({ error: 'Bad rating' }, { status: 400 });
    const turnKey = typeof body.feedback.turnKey === 'string' && KEY_RE.test(body.feedback.turnKey) ? body.feedback.turnKey : null;
    const text = typeof body.feedback.text === 'string' ? body.feedback.text.trim().slice(0, 1000) : '';
    feedback = { _key: newKey(), _type: 'mobbinFeedback', ...(turnKey ? { turnKey } : {}), rating, ...(text ? { text } : {}), at: now };
  }
  if (typeof body.pinned === 'boolean') set.pinned = body.pinned;
  if (typeof body.title === 'string' && body.title.trim()) set.title = body.title.trim().slice(0, 80);
  if ('folderId' in body) {
    if (body.folderId === null) unset.push('folder');
    else if (typeof body.folderId === 'string' && /^mobbinFolder-[a-f0-9-]{36}$/.test(body.folderId)) {
      const exists = await writeClient.fetch(`defined(*[_id == $f][0]._id)`, { f: body.folderId });
      if (!exists) return NextResponse.json({ error: 'Unknown folder' }, { status: 400 });
      set.folder = { _type: 'reference', _ref: body.folderId };
    } else return NextResponse.json({ error: 'Bad folder' }, { status: 400 });
  }
  if (body.action === 'more') searches.filter((s) => s.status === 'done' || s.status === 'failed' || s.status === 'stopped').forEach((s) => requeue(s._key));
  let stopped = 0;
  if (body.action === 'stop') {
    for (const s of searches.filter((x) => x.status === 'queued' || x.status === 'running')) {
      set[`searches[_key=="${s._key}"].status`] = 'stopped';
      set[`searches[_key=="${s._key}"].completedAt`] = now;
      unset.push(`searches[_key=="${s._key}"].stage`);
      stopped++;
    }
    if (!stopped) return NextResponse.json({ error: 'Nothing is running' }, { status: 409 });
  }
  // One turn's failed searches when it's given (null is the brief itself), else all of them.
  if (body.action === 'retry') searches.filter((s) => s.status === 'failed' && (!('turnKey' in body) || (s.turnKey ?? null) === body.turnKey)).forEach((s) => requeue(s._key));

  if (body.search) {
    const key = String(body.search.key ?? '');
    const s = KEY_RE.test(key) ? searches.find((x) => x._key === key) : undefined;
    if (!s) return NextResponse.json({ error: 'Unknown search' }, { status: 400 });
    if (body.search.action === 'remove') {
      if (s.status === 'running') return NextResponse.json({ error: 'That search is still running' }, { status: 409 });
      if (s.hasResults) return NextResponse.json({ error: 'That search already has results' }, { status: 409 });
      unset.push(`searches[_key=="${key}"]`);
    } else if (body.search.action === 'more' || body.search.action === 'retry') {
      if (s.status === 'queued' || s.status === 'running') return NextResponse.json({ error: 'Already queued' }, { status: 409 });
      requeue(key);
    } else return NextResponse.json({ error: 'Bad action' }, { status: 400 });
  }

  if (body.addSearch) {
    const query = typeof body.addSearch.query === 'string' ? body.addSearch.query.trim().slice(0, 200) : '';
    const platform = body.addSearch.platform === 'ios' ? 'ios' : 'web';
    if (query.length < 2) return NextResponse.json({ error: 'Type a search' }, { status: 400 });
    if (searches.length >= 24) return NextResponse.json({ error: "This brief has plenty of searches; start a new one" }, { status: 400 });
    const source = sourceOf(body.addSearch.source);
    insert = searchItem(newKey(), { query, platform: source === 'mobbin' ? platform : 'web', source }, now);
    set.requestedAt = now;
  }

  if (!Object.keys(set).length && !unset.length && !insert && !feedback) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });

  let p = writeClient.patch(id);
  if (Object.keys(set).length) p = p.set(set);
  if (unset.length) p = p.unset(unset);
  if (insert) p = p.setIfMissing({ searches: [] }).append('searches', [insert]);
  if (feedback) p = p.setIfMissing({ feedback: [] }).append('feedback', [feedback]);
  if (stopped) {
    p = p.setIfMissing({ events: [] }).append('events', [
      { _key: newKey(), _type: 'mobbinEvent', at: now, text: `Stopped ${stopped} ${stopped === 1 ? 'search' : 'searches'}` },
    ]);
  }
  await p.commit();
  revalidateTag('mobbin');
  return NextResponse.json({ ok: true });
}

/** DELETE → removes the brief and the images of results that weren't saved to the library. */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!BRIEF_ID_RE.test(id)) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const doc = await writeClient.fetch<{ refs: (string | null)[] | null } | null>(
    `*[_type == "mobbinBrief" && _id == $id][0]{ "refs": array::unique([...results[].image.asset._ref, ...fromNotes[].snapshot.asset._ref]) }`,
    { id },
  );
  if (!doc) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  await writeClient.delete(id);
  for (const ref of (doc.refs ?? []).filter((r): r is string => Boolean(r))) {
    const used = await writeClient.fetch<number>(`count(*[references($ref)])`, { ref });
    if (used === 0) await writeClient.delete(ref).catch(() => {});
  }
  revalidateTag('mobbin');
  return NextResponse.json({ ok: true });
}

/**
 * POST { text, further?, library? } → a follow-up: Claude plans new searches in the light of the
 * brief; they're queued. With `further`, text is optional and the plan follows the reference's
 * traits. With `library`, text is optional and only the library is searched, for a brief that
 * hasn't looked there; later follow-ups can then use it too.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'Claude is not configured' }, { status: 503 });
  const { id } = await params;
  if (!BRIEF_ID_RE.test(id)) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const library = body.library === true;
  const further = !library && body.further === true;
  const text = (typeof body.text === 'string' ? body.text.trim().slice(0, 2000) : '') || (library ? LOOK_IN_LIBRARY : further ? GO_FURTHER : '');
  if (text.length < 2) return NextResponse.json({ error: 'Type a follow-up' }, { status: 400 });

  const doc = await writeClient.fetch<{
    brief: string;
    platform: string | null;
    sources: string[] | null;
    fromNotes: StoredStart[] | null;
    searches: { query: string; platform: string; source?: string }[] | null;
  } | null>(`*[_type == "mobbinBrief" && _id == $id][0]{ brief, platform, sources, fromNotes, "searches": searches[]{ query, platform, source } }`, { id });
  if (!doc) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const earlier = (doc.searches ?? []).map((s) => ({
    query: s.query,
    platform: (s.platform === 'ios' ? 'ios' : 'web') as 'ios' | 'web',
    source: sourceOf(s.source),
  }));
  const stored: ResearchSource[] = Array.isArray(doc.sources) ? RESEARCH_SOURCES.filter((s) => doc.sources!.includes(s) || (further && s === 'museum')) : further ? ['mobbin', 'museum'] : ['mobbin'];
  const sources: ResearchSource[] = library ? ['library'] : process.env.ARENA_ACCESS_TOKEN ? stored : stored.filter((s) => s !== 'arena');
  if (!sources.length) return NextResponse.json({ error: 'Are.na is not connected yet (ARENA_ACCESS_TOKEN)' }, { status: 503 });
  if (earlier.length >= 24) return NextResponse.json({ error: 'This brief has plenty of searches; start a new one' }, { status: 400 });

  let plan;
  try {
    const platform = doc.platform === 'ios' || doc.platform === 'web' ? doc.platform : 'any';
    plan = await planBrief(doc.brief, platform, { text, earlier }, {
      sources,
      feedback: await getRecentFeedback().catch(() => []),
      images: further || library ? await notePictures(doc.fromNotes) : [],
      further,
    });
  } catch (e) {
    if (e instanceof PlanRefusedError) return NextResponse.json({ error: e.message }, { status: 422 });
    if (e instanceof Anthropic.APIError) {
      console.error('mobbin follow-up', e.status, e.message);
      return NextResponse.json({ error: 'Claude could not plan this right now. Try again.' }, { status: 502 });
    }
    throw e;
  }

  const now = new Date().toISOString();
  const turnKey = newKey();
  await writeClient
    .patch(id)
    .setIfMissing({ turns: [], searches: [] })
    .append('turns', [{ _key: turnKey, _type: 'mobbinTurn', text, at: now }])
    .append(
      'searches',
      plan.searches.map((s) => ({ ...searchItem(newKey(), s, now), turnKey })),
    )
    .set({ requestedAt: now, ...(library ? { sources: RESEARCH_SOURCES.filter((s) => s === 'library' || stored.includes(s)) } : {}) })
    .commit();
  revalidateTag('mobbin');
  return NextResponse.json({ ok: true, turnKey });
}
