/**
 * Why a search result matched: each item is filed under the first place, in this order,
 * where one of the search words appears. The home page shows results in these sections.
 */

import { KIND_LABELS, type LibraryCollection, type LibraryItem } from './library-types';

export type MatchSection = 'title' | 'notes' | 'project' | 'filed' | 'maker' | 'look' | 'details';

export const SECTION_LABELS: Record<MatchSection, string> = {
  title: 'In the title',
  notes: 'In the notes',
  project: 'In a project',
  filed: 'In its Type or a collection',
  maker: 'By who made it',
  look: 'In the picture',
  details: 'In the details',
};

export const SECTION_ORDER: MatchSection[] = ['title', 'notes', 'project', 'filed', 'maker', 'look', 'details'];

type Field = { section: MatchSection; label: string | null; text: string };

export type SearchIndexEntry = { all: string; fields: Field[] };

const lower = (s: string | null | undefined) => (s ?? '').toLowerCase();

export function buildIndexEntry(
  it: LibraryItem,
  typeName: string | null,
  collections: (LibraryCollection | undefined)[],
): SearchIndexEntry {
  const raw: Field[] = [
    { section: 'title', label: null, text: it.title },
    ...it.noteText.map((t) => ({ section: 'notes' as const, label: null, text: t })),
    ...collections
      .filter((c): c is LibraryCollection => Boolean(c))
      .map((c) => ({ section: c.kind === 'project' ? ('project' as const) : ('filed' as const), label: null, text: c.name })),
    { section: 'filed', label: null, text: typeName ?? '' },
    { section: 'maker', label: null, text: [it.creator?.name, it.creator?.handle].filter(Boolean).join(' ') },
    { section: 'look', label: null, text: it.look ?? '' },
    { section: 'details', label: 'Caption', text: it.caption ?? '' },
    { section: 'details', label: 'Claude’s note', text: it.claudeNote ?? '' },
    { section: 'details', label: 'Link', text: [it.url, ...it.links].filter(Boolean).join(' ') },
    { section: 'details', label: null, text: `${it.fileType} ${KIND_LABELS[it.kind]}` },
  ];
  const fields = raw.filter((f) => f.text);
  return { all: fields.map((f) => lower(f.text)).join('\n'), fields };
}

export const matchesAll = (entry: SearchIndexEntry | undefined, terms: string[]) =>
  Boolean(entry) && terms.every((t) => entry!.all.includes(t));

/** A short piece of `text` around the first search word in it. */
function snippet(text: string, terms: string[], room = 90) {
  const flat = text.replace(/\s+/g, ' ').trim();
  const l = flat.toLowerCase();
  const at = Math.min(...terms.map((t) => l.indexOf(t)).filter((i) => i >= 0));
  if (!Number.isFinite(at) || flat.length <= room) return flat;
  // Start and end on whole words.
  let start = Math.max(0, at - 24);
  if (start > 0) start = flat.lastIndexOf(' ', start) + 1;
  let end = Math.min(flat.length, start + room);
  if (end < flat.length) end = Math.max(at + 1, flat.lastIndexOf(' ', end));
  return `${start > 0 ? '…' : ''}${flat.slice(start, end).trim()}${end < flat.length ? '…' : ''}`;
}

/**
 * The section an item belongs in, and for notes and details, the words that matched, so
 * the result can show them.
 */
export function matchReason(entry: SearchIndexEntry, terms: string[]): { section: MatchSection; why: string | null } {
  for (const section of SECTION_ORDER) {
    const hit = entry.fields.find((f) => f.section === section && terms.some((t) => lower(f.text).includes(t)));
    if (!hit) continue;
    if (section === 'notes') return { section, why: `“${snippet(hit.text, terms)}”` };
    if (section === 'look') return { section, why: snippet(hit.text, terms) };
    if (section === 'details' && hit.label) return { section, why: `${hit.label}: ${snippet(hit.text, terms)}` };
    return { section, why: null };
  }
  return { section: 'details', why: null };
}
