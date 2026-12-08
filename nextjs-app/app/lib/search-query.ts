/**
 * Library search with filters: `project:GS type:motion by:@rauno site:mobbin.com color:#ff5a1f hover states`.
 * Known `key:value` tokens filter; everything else is free text. Values with spaces go in
 * quotes (`project:"Bus Stops"`) or with dashes (`project:bus-stops`).
 */

import { colorDistance } from './color';
import type { LibraryItem } from './library-types';

export type SearchKey = 'project' | 'collection' | 'type' | 'kind' | 'by' | 'site' | 'color';

export const SEARCH_KEYS: { key: SearchKey; hint: string; aliases: string[] }[] = [
  { key: 'project', hint: 'Items in a project', aliases: ['proj', 'p'] },
  { key: 'collection', hint: 'Items in any collection', aliases: ['col', 'in'] },
  { key: 'type', hint: 'Websites, Interfaces, Motion…', aliases: ['t'] },
  { key: 'kind', hint: 'Image, video, link, GIF or PDF', aliases: ['is', 'format'] },
  { key: 'by', hint: 'Who made it', aliases: ['creator', 'author'] },
  { key: 'site', hint: 'Where it came from', aliases: ['from', 'source'] },
  { key: 'color', hint: 'Items in a color, like #ff5a1f', aliases: ['colour'] },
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
