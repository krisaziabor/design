/**
 * Library search with filters: `project:GS type:motion by:@rauno site:mobbin.com color:#ff5a1f added:10-2026..12-2026 hover states`.
 * Known `key:value` tokens filter; everything else is free text. Values with spaces go in
 * quotes (`project:"Bus Stops"`) or with dashes (`project:bus-stops`).
 */

import { colorDistance } from './color';
import type { LibraryItem } from './library-types';

export type SearchKey = 'project' | 'collection' | 'type' | 'kind' | 'by' | 'site' | 'color' | 'added';

export const SEARCH_KEYS: { key: SearchKey; hint: string; aliases: string[] }[] = [
  { key: 'project', hint: 'Items in a project', aliases: ['proj', 'p'] },
  { key: 'collection', hint: 'Items in any collection', aliases: ['col', 'in'] },
  { key: 'type', hint: 'Websites, Interfaces, Motion…', aliases: ['t'] },
  { key: 'kind', hint: 'Image, video, link, GIF or PDF', aliases: ['is', 'format'] },
  { key: 'by', hint: 'Who made it', aliases: ['creator', 'author'] },
  { key: 'site', hint: 'Where it came from', aliases: ['from', 'source'] },
  { key: 'color', hint: 'Items in a color, like #ff5a1f', aliases: ['colour'] },
  { key: 'added', hint: 'When it was saved: a day, month or range', aliases: ['date', 'saved'] },
];

const KEY_OF = new Map<string, SearchKey>(
  SEARCH_KEYS.flatMap(({ key, aliases }) => [key, ...aliases].map((a) => [a, key] as [string, SearchKey])),
);

export type SearchFilter = { key: SearchKey; value: string };
export type ParsedSearch = { terms: string[]; filters: SearchFilter[] };

const TOKEN = /([a-z]+):(?:"([^"]*)"?|(\S*))|"([^"]*)"?|(\S+)/gi;

export function parseSearch(input: string): ParsedSearch {
  const terms: string[] = [];
  const filters: SearchFilter[] = [];
  for (const m of input.matchAll(TOKEN)) {
    const key = m[1] ? KEY_OF.get(m[1].toLowerCase()) : undefined;
    if (key) {
      const value = (m[2] ?? m[3] ?? '').trim();
      if (value) filters.push({ key, value });
      continue;
    }
    const text = (m[4] ?? m[5] ?? m[0]).trim().toLowerCase();
    if (text) terms.push(text);
  }
  return { terms, filters };
}

/** Lowercase, letters and digits only: "Bus Stops", "bus-stops" and "busstops" all match. */
export const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Exact match first; otherwise the value starts a word of the name. */
export function matchesName(value: string, ...names: (string | null | undefined)[]) {
  const v = norm(value);
  if (!v) return true;
  return names.some((n) => {
    if (!n) return false;
    if (norm(n) === v) return true;
    return n
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .some((_, i, words) => norm(words.slice(i).join('')).startsWith(v));
  });
}

/** The token the caret is in, and where it starts and ends, for suggestions. */
export function tokenAt(input: string, caret: number) {
  let start = caret;
  let quoted = false;
  // Walk back to the token start, stepping over a quoted value's spaces.
  for (let i = caret - 1; i >= 0; i--) {
    const ch = input[i];
    if (ch === '"') quoted = !quoted;
    if (/\s/.test(ch) && !quoted) break;
    start = i;
  }
  let end = caret;
  while (end < input.length && !/\s/.test(input[end])) end++;
  const text = input.slice(start, end);
  const m = text.match(/^([a-z]+):"?([^"]*)"?$/i);
  const key = m ? KEY_OF.get(m[1].toLowerCase()) ?? null : null;
  return { start, end, text, key, value: key ? m![2] : '' };
}

/** `key:value`, quoting the value when it has spaces. */
export function filterToken(key: SearchKey, value: string) {
  return `${key}:${/\s/.test(value) ? `"${value}"` : value}`;
}

/** How close an item is to a color: colors picked in its notes count most, then its main colors. */
export function colorScore(it: Pick<LibraryItem, 'colors' | 'picked'>, hex: string) {
  let best = Infinity;
  it.picked.forEach((c) => (best = Math.min(best, colorDistance(hex, c) - 4)));
  // The palette's first swatch is the dominant one; later ones cover less of the image.
  it.colors.forEach((c, i) => (best = Math.min(best, colorDistance(hex, c) + i * 1.5)));
  return best;
}

/** Scores under this count as "in that color". */
export const COLOR_MATCH = 18;

// ── Dates (added:) ─────────────────────────────────────────

/**
 * A date or range for `added:`, in local time. One end is MM-DD-YYYY (a day), MM-YYYY (a
 * month) or YYYY (a year); `/` and `.` work as separators too. A range joins two with `..`
 * (or ` to ` inside quotes), and either end can be left open: `10-2026..` is since October.
 */
export type DateRange = { from: number; to: number; label: string };

type Span = { from: Date; to: Date; label: string };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseSpan(raw: string): Span | null {
  const v = raw.trim();
  let m = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) {
    const [mo, d, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const from = new Date(y, mo - 1, d);
    if (mo < 1 || mo > 12 || from.getMonth() !== mo - 1 || from.getDate() !== d) return null;
    return { from, to: new Date(y, mo - 1, d + 1), label: `${MONTHS[mo - 1]} ${d}, ${y}` };
  }
  m = v.match(/^(\d{1,2})[-/.](\d{4})$/);
  if (m) {
    const [mo, y] = [Number(m[1]), Number(m[2])];
    if (mo < 1 || mo > 12) return null;
    return { from: new Date(y, mo - 1, 1), to: new Date(y, mo, 1), label: `${MONTHS[mo - 1]} ${y}` };
  }
  m = v.match(/^(\d{4})$/);
  if (m) {
    const y = Number(m[1]);
    return { from: new Date(y, 0, 1), to: new Date(y + 1, 0, 1), label: String(y) };
  }
  return null;
}

export function parseDateRange(value: string): DateRange | null {
  const parts = value.split(/\s*\.\.\s*|\s+to\s+|\s*–\s*/i);
  if (parts.length === 1) {
    const s = parseSpan(parts[0]);
    return s ? { from: s.from.getTime(), to: s.to.getTime(), label: s.label } : null;
  }
  if (parts.length !== 2) return null;
  const [a, b] = parts.map((p) => p.trim());
  const start = a ? parseSpan(a) : null;
  const end = b ? parseSpan(b) : null;
  if ((a && !start) || (b && !end) || (!start && !end)) return null;
  if (start && end && end.to <= start.from) return null;
  const label = start && end ? `${start.label} – ${end.label}` : start ? `Since ${start.label}` : `Through ${end!.label}`;
  return { from: start ? start.from.getTime() : -Infinity, to: end ? end.to.getTime() : Infinity, label };
}

/** When an item was saved, in local time ("2026-12-08" is that day here, not UTC midnight). */
export function addedTime(dateAdded: string | null): number | null {
  if (!dateAdded) return null;
  const d = dateAdded.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const t = d ? new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3])).getTime() : Date.parse(dateAdded);
  return Number.isFinite(t) ? t : null;
}

export function inRange(dateAdded: string | null, r: DateRange) {
  const t = addedTime(dateAdded);
  return t !== null && t >= r.from && t < r.to;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const formatDay = (d: Date) => `${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${d.getFullYear()}`;
export const formatMonth = (d: Date) => `${pad(d.getMonth() + 1)}-${d.getFullYear()}`;

/**
 * The format still to type, for the end being typed: under "12-0" it's "12-0_-____" for a
 * day. Shown in the suggestions so the expected shape is always in view.
 */
export function dateTemplate(value: string) {
  const end = value.split(/\.\.|\s+to\s+/i).pop() ?? '';
  const t = end.trim();
  const day = 'MM-DD-YYYY';
  const month = 'MM-YYYY';
  // After "MM-" with four digits coming, it's a month; with one or two, a day.
  const looksMonth = /^\d{1,2}[-/.]\d{3,4}$/.test(t);
  const shape = looksMonth ? month : day;
  let out = '';
  let i = 0;
  for (const ch of shape) {
    if (i < t.length) {
      out += /[-/.]/.test(t[i]) && ch === '-' ? t[i] : /[MDY]/.test(ch) ? t[i] : ch;
      i++;
    } else out += ch;
  }
  return { typed: t, shape, rest: out.slice(t.length), looksMonth };
}
