import 'server-only';
import { writeClient } from '@/sanity/lib/write-client';
import type { PastFeedback } from './mobbin-plan';
import { SOURCE_LABELS, sourceOf } from './mobbin-types';

/**
 * The designer's latest ratings of research results, with the brief and searches each
 * one judged, for the planner to learn from. Newest first.
 */
export async function getRecentFeedback(limit = 15): Promise<PastFeedback[]> {
  const briefs = await writeClient.fetch<
    {
      brief: string;
      turns: { _key: string; text: string }[] | null;
      searches: { turnKey?: string; query: string; source?: string }[] | null;
      feedback: { turnKey?: string; rating: string; text?: string; at: string }[];
    }[]
  >(
    `*[_type == "mobbinBrief" && count(feedback) > 0] | order(_updatedAt desc)[0...40]{
      brief, "turns": turns[]{ _key, text }, "searches": searches[]{ turnKey, query, source }, feedback
    }`,
  );
  const all = briefs.flatMap((b) =>
    b.feedback.map((f) => {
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
  return all
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit)
    .map(({ at: _at, ...rest }) => rest);
}
