import { NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/server';
import { clientNoCdn } from '@/sanity/lib/client-no-cdn';
import { sourceOf } from '@/app/lib/mobbin-types';
import { briefStatus, siteWaiting, type StatusSearch } from '@/app/lib/research-status';

export const dynamic = 'force-dynamic';

/** Briefs still searching, and ones touched in the last three days. */
const QUERY = `*[_type == "mobbinBrief" && (count(searches[status in ["queued", "running"]]) > 0 || _updatedAt > $since)]
  | order(coalesce(requestedAt, _createdAt) desc)[0...12]{
    _id, _updatedAt, title, brief, requestedAt,
    "lastTurnKey": turns[-1]._key,
    "searches": searches[]{ _key, source, turnKey, status, stage, kept, error, requestedAt, startedAt, completedAt },
    "results": results[]{ searchKey, source },
    "lastEvent": events[-1]{ at, text }
  }`;

/**
 * GET → where recent Research briefs stand, for the status pill and the sidebar dot on
 * every page, plus which briefs have library, Are.na or museum searches waiting for the site to run.
 */
export async function GET() {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const since = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
  const raw: any[] = await clientNoCdn.fetch(QUERY, { since }, { cache: 'no-store' });
  const briefs = raw.map((b) => {
    const searches: StatusSearch[] = (b.searches ?? []).map((s: any) => ({
      key: s._key,
      source: sourceOf(s.source),
      turnKey: s.turnKey ?? null,
      status: ['queued', 'running', 'done', 'failed', 'stopped'].includes(s.status) ? s.status : 'queued',
      stage: s.stage ?? null,
      kept: typeof s.kept === 'number' ? s.kept : null,
      error: s.error ?? null,
      requestedAt: s.requestedAt ?? null,
      startedAt: s.startedAt ?? null,
      completedAt: s.completedAt ?? null,
    }));
    return {
      status: briefStatus({
        id: b._id,
        title: b.title || b.brief?.slice(0, 60) || 'Untitled brief',
        lastTurnKey: b.lastTurnKey ?? null,
        searches,
        results: b.results ?? [],
        lastEvent: b.lastEvent ?? null,
        requestedAt: b.requestedAt ?? null,
        updatedAt: b._updatedAt,
      }),
      waiting: siteWaiting(searches),
    };
  });
  return NextResponse.json({
    briefs: briefs.map((b) => b.status),
    siteWaiting: briefs.filter((b) => b.waiting).map((b) => b.status.id),
  });
}
