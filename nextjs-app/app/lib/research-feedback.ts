import 'server-only';
import { writeClient } from '@/sanity/lib/write-client';
import type { PastFeedback } from './mobbin-plan';
import { SOURCE_LABELS, sourceOf } from './mobbin-types';

/**
 * What the designer made of recent research, for the planner to learn from: their ratings,
 * with the brief and searches each one judged, and what they thought worth saving to the
 * library, which says as much without being asked. Newest first.
 */
export async function getRecentFeedback(limit = 15): Promise<PastFeedback[]> {
  const briefs = await writeClient.fetch<
    {
      brief: string;
      turns: { _key: string; text: string }[] | null;
      searches: { _key: string; turnKey?: string; query: string; source?: string }[] | null;
      feedback: { turnKey?: string; rating: string; text?: string; at: string }[] | null;
      updatedAt: string;
      total: number;
      saved: { title: string | null; searchKey: string | null }[] | null;
    }[]
  >(
    `*[_type == "mobbinBrief" && (count(feedback) > 0 || count(results[defined(savedElement) && source != "library"]) > 0)] | order(_updatedAt desc)[0...40]{
      brief, "turns": turns[]{ _key, text }, "searches": searches[]{ _key, turnKey, query, source }, feedback, "updatedAt": _updatedAt,
      "total": count(results[source != "library"]),
      "saved": results[defined(savedElement) && source != "library"]{ "title": appName, searchKey }
    }`,
  );
  const rated = briefs.flatMap((b) =>
    (b.feedback ?? []).map((f) => {
      const turn = f.turnKey ? b.turns?.find((t) => t._key === f.turnKey) : null;
      const searches = (b.searches ?? [])
        .filter((s) => (f.turnKey ? s.turnKey === f.turnKey : !s.turnKey))
        .map((s) => `${s.query} (${SOURCE_LABELS[sourceOf(s.source)]})`);
      return {
        at: f.at,
        rating: f.rating,
        text: f.text || null,
        brief: turn ? `${b.brief} / follow-up: ${turn.text}` : b.brief,
        searches,
      };
    }),
  );
  const saved = briefs.flatMap((b) => {
    if (!b.saved?.length) return [];
    const from = new Set(b.saved.map((r) => r.searchKey));
    return {
      at: b.updatedAt,
      rating: 'saved',
      text: `kept ${b.saved.length} of ${b.total} results for good: ${b.saved.map((r) => r.title).filter(Boolean).slice(0, 8).join(', ')}`,
      brief: b.brief,
      searches: (b.searches ?? []).filter((s) => from.has(s._key)).map((s) => `${s.query} (${SOURCE_LABELS[sourceOf(s.source)]})`),
    };
  });
  return [...rated, ...saved]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit)
    .map(({ at: _at, ...rest }) => rest);
}
