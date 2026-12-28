import 'server-only';
import { writeClient } from '@/sanity/lib/write-client';
import { openLabel, SOURCE_LABELS, sourceOf, type MobbinPlatform, type ResearchSource } from './mobbin-types';
import { imageFile } from './share';
import type { SharedResearch, SharedResult, SharedSection } from './share-types';

type Raw = {
  brief: {
    made: string;
    title?: string;
    brief?: string;
    summary?: string;
    from: { _key: string; snapshot: string | null; noteRef: string | null; item: { title: string | null; ref: string | null } | null }[] | null;
    searches: { _key: string; source?: string; query?: string; platform?: string; trait?: string; leap?: boolean; why?: string }[] | null;
    results:
      | {
          _key: string;
          searchKey?: string;
          source?: string;
          sourceUrl?: string;
          mobbinUrl?: string;
          maker?: string;
          appName?: string;
          note?: string;
          ref: string | null;
        }[]
      | null;
  } | null;
};

const QUERY = `{
  "brief": *[_type == "mobbinBrief" && _id == $id][0]{
    "made": _createdAt, title, brief, summary,
    "from": fromNotes[]{ _key, "snapshot": snapshot.asset._ref, "noteRef": *[_type == "elements" && _id == ^.itemId][0].comments[_key == ^.noteKey][0].snapshot.asset._ref,
      "item": *[_type == "elements" && _id == ^.itemId][0]{ "title": fileName, "ref": coalesce(image.asset._ref, thumbnail.asset._ref) } },
    "searches": searches[]{ _key, source, query, platform, trait, leap, why },
    "results": results[]{ _key, searchKey, source, sourceUrl, mobbinUrl, maker, appName, note, "ref": image.asset._ref }
  }
}`;

/**
 * Only what was typed: a brief started from an item or a note goes on to describe it in
 * words the site wrote (markBrief and noteBrief in notes.ts), with its filing and the note itself.
 */
const typed = (brief: string, started: boolean) => (started ? brief.replace(/(?:^|\n\n---\n\n)(?:Starting from|From a note on) “[\s\S]*$/, '') : brief).trim();

const web = (u?: string | null) => (u && /^https?:\/\//i.test(u) ? u : null);

/** A name worth printing. Pictures from Are.na are often called after their file; those go by their note instead. */
export function printable(name?: string | null) {
  const n = (name ?? '').replace(/\.(jpe?g|png|webp|gif|avif)(\?.*)?$/i, '').trim();
  if (!n || n !== (name ?? '').trim()) return null;
  return /^(untitled|image|img|cleanshot|screenshot|screen shot|tumblr_)/i.test(n) || (/^[\w-]{16,}$/.test(n) && /\d/.test(n)) ? null : n;
}

/** Now and then a note comes back as a stray character. */
const written = (note?: string | null) => (note && note.trim().length > 3 ? note.trim() : null);

/**
 * What a shared research page shows: the title, what was found, and each result with why it
 * fits. The brief's own words and the pictures it started from come along only when that was
 * chosen. Never what the library covers or lacks, how anything is filed, follow-ups,
 * activity or feedback.
 */
export async function sharedResearch(briefId: string, withBrief: boolean): Promise<SharedResearch | null> {
  const { brief: b } = await writeClient.fetch<Raw>(QUERY, { id: briefId }, { cache: 'no-store' });
  if (!b) return null;

  const bySearch = new Map<string, SharedResult[]>();
  for (const r of b.results ?? []) {
    const image = imageFile(r.ref);
    if (!image || !r.searchKey) continue;
    const source = sourceOf(r.source);
    const page = source === 'library' ? null : web(r.mobbinUrl);
    const list = bySearch.get(r.searchKey) ?? [];
    list.push({
      key: r._key,
      title: printable(r.appName),
      maker: r.maker || null,
      note: written(r.note),
      image,
      original: web(r.sourceUrl),
      page: page ? { href: page, label: openLabel({ source, mobbinUrl: page }) } : null,
    });
    bySearch.set(r.searchKey, list);
  }

  const sections: SharedSection[] = [];
  const sources = new Set<ResearchSource>();
  for (const s of b.searches ?? []) {
    const results = bySearch.get(s._key);
    if (!results) continue;
    const source = sourceOf(s.source);
    sources.add(source);
    const platform: MobbinPlatform = s.platform === 'ios' ? 'ios' : 'web';
    const search = {
      key: s._key,
      query: s.query ?? '',
      why: s.why || null,
      source,
      where: source === 'mobbin' ? `Mobbin, ${platform === 'ios' ? 'iOS' : 'web'}` : SOURCE_LABELS[source],
      leap: Boolean(s.leap),
      platform,
      results,
    };
    const trait = s.trait || null;
    const same = trait ? sections.find((x) => x.trait === trait) : undefined;
    if (same) same.searches.push(search);
    else sections.push({ key: s._key, trait, searches: [search] });
  }

  const from = (b.from ?? []).flatMap((f) => {
    if (!f.item) return [];
    const image = imageFile(f.snapshot ?? f.noteRef ?? f.item.ref);
    return image ? [{ key: f._key, title: f.item.title?.replace(/\.[a-z0-9]{2,5}$/i, '') || 'Untitled', image }] : [];
  });

  const text = withBrief ? typed(b.brief ?? '', Boolean(b.from?.length)) : '';

  return {
    // An untitled brief is named after its first words, which are only shown by choice.
    title: b.title || 'Design research',
    made: new Date(b.made).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
    summary: b.summary || null,
    brief: text || (withBrief && from.length) ? { text: text || null, from } : null,
    sections,
    sources: [...sources],
    count: sections.reduce((n, x) => n + x.searches.reduce((m, s) => m + s.results.length, 0), 0),
  };
}

/** The picture files a shared research page may serve. */
export function researchFiles(r: SharedResearch) {
  return new Set([...(r.brief?.from ?? []).map((f) => f.image.file), ...r.sections.flatMap((x) => x.searches.flatMap((s) => s.results.map((y) => y.image.file)))]);
}
