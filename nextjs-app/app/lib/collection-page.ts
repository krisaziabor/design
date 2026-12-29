import type { LibraryCollection, LibraryItem } from './library-types';
import type { Note } from './notes';

/**
 * What a collection page says, for the owner's page and the shared one alike. Runs on both sides, so nothing here reads or writes.
 */

// ── The introduction ──

/** A run of words, or words that lead to an item. */
export type IntroSpan = { text: string; item: string | null };
/** Paragraphs of runs. */
export type Intro = IntroSpan[][];

const MAX_PARAGRAPHS = 80;
const MAX_LENGTH = 12_000;
const ITEM_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

/** Runs joined where nothing changes between them, with empty ones and the blank lines at either end gone. */
export function tidyIntro(intro: Intro): Intro {
  const paragraphs = intro.map((p) => {
    const out: IntroSpan[] = [];
    for (const s of p) {
      if (!s.text) continue;
      const last = out[out.length - 1];
      if (last && last.item === s.item) last.text += s.text;
      else out.push({ ...s });
    }
    return out;
  });
  const blank = (p: IntroSpan[]) => p.every((s) => !s.text.trim());
  while (paragraphs.length && blank(paragraphs[0])) paragraphs.shift();
  while (paragraphs.length && blank(paragraphs[paragraphs.length - 1])) paragraphs.pop();
  return paragraphs;
}

/** An introduction as sent by a browser, or null when it isn't one or is too long. */
export function readIntro(x: unknown): Intro | null {
  if (!Array.isArray(x) || x.length > MAX_PARAGRAPHS) return null;
  let length = 0;
  const out: Intro = [];
  for (const p of x) {
    if (!Array.isArray(p)) return null;
    const spans: IntroSpan[] = [];
    for (const s of p) {
      if (!s || typeof s.text !== 'string') return null;
      if (s.item !== null && !(typeof s.item === 'string' && ITEM_ID.test(s.item))) return null;
      length += s.text.length;
      spans.push({ text: s.text, item: s.item });
    }
    out.push(spans);
  }
  return length > MAX_LENGTH ? null : tidyIntro(out);
}

type Block = {
  _type: 'block';
  _key: string;
  style: 'normal';
  markDefs: { _type: 'itemLink'; _key: string; itemId: string }[];
  children: { _type: 'span'; _key: string; text: string; marks: string[] }[];
};

/** As Sanity's own rich text, so Studio can read and edit it. */
export function introToBlocks(intro: Intro): Block[] {
  return intro.map((p, i) => {
    const markDefs: Block['markDefs'] = [];
    const children = (p.length ? p : [{ text: '', item: null }]).map((s, j) => {
      if (s.item) markDefs.push({ _type: 'itemLink', _key: `l${i}-${j}`, itemId: s.item });
      return { _type: 'span' as const, _key: `s${i}-${j}`, text: s.text, marks: s.item ? [`l${i}-${j}`] : [] };
    });
    return { _type: 'block', _key: `p${i}`, style: 'normal', markDefs, children };
  });
}

export function introFromBlocks(blocks: unknown): Intro {
  if (!Array.isArray(blocks)) return [];
  return tidyIntro(
    (blocks as Partial<Block>[])
      .filter((b) => b?._type === 'block')
      .map((b) => {
        const links = new Map((b.markDefs ?? []).filter((m) => m._type === 'itemLink').map((m) => [m._key, m.itemId]));
        return (b.children ?? []).map((c) => ({ text: c.text ?? '', item: (c.marks ?? []).map((m) => links.get(m)).find(Boolean) ?? null }));
      }),
  );
}

// ── Footnotes ──

/** Each item the words lead to, numbered in the order it's first mentioned. The same item keeps its number. */
export function footnotes(intro: Intro): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of intro.flat()) if (s.item && !out.has(s.item)) out.set(s.item, out.size + 1);
  return out;
}

// ── Order ──

export const MAX_ORDER = 5000;

/** Items in the order they were arranged in. Anything not placed yet follows, in the order it came. */
export function inOrder<T extends { id: string }>(items: T[], order: string[]): T[] {
  if (!order.length) return items;
  const place = new Map(order.map((id, i) => [id, i]));
  const at = (it: T) => place.get(it.id) ?? order.length;
  return [...items].sort((a, b) => at(a) - at(b));
}

/** An order as sent by a browser, or null when it isn't one. */
export function readOrder(x: unknown): string[] | null {
  if (!Array.isArray(x) || x.length > MAX_ORDER || new Set(x).size !== x.length) return null;
  return x.every((id) => typeof id === 'string' && ITEM_ID.test(id)) ? x : null;
}

// ── Words ──

export const WELCOME = 'Welcome to my design library';
export const MAX_WELCOME = 400;
export const MAX_LETTER = 1200;

/** Projects carry “(project)” when a theme has the same name; that's for the sidebar only. */
export const collectionTitle = (name: string) => name.replace(/ \(project\)$/, '');

/** The shared collections whose visitors can read the notes on an item. */
export const sharedNames = (item: LibraryItem, collections: LibraryCollection[]) =>
  collections.filter((c) => c.shared && item.collectionIds.includes(c.id)).map((c) => collectionTitle(c.name));

/** Names nobody gave: “Image”, “CleanShot 2026-…”, a run of random characters, a site's own “An image added by…”. */
const NOT_A_TITLE = [
  /^(image|img|video|untitled|download|file|photo|cleanshot|screen ?shot|screen ?recording|frame|group)\b[\s\d_.:@x()-]*(at\b.*)?$/i,
  /^(cleanshot|screen ?shot|screen ?recording|img)[\s_-]?\d/i,
  /^(?=\S*\d)[A-Za-z0-9_-]{10,}$/,
  /^[0-9a-f]{16,}(?![A-Za-z])/i,
  /^an? (image|video|photo) (added|uploaded|shared) by /i,
  /\b(photo|video|reel) (shared )?by .+ on [A-Z][a-z]+ \d/i,
];
/** A title worth showing a visitor, or null. */
export const spokenTitle = (title: string) => (NOT_A_TITLE.some((r) => r.test(title.trim())) ? null : title.trim());

/** What a visitor's page is made from. Media addresses already belong to the page they're on. */
export type CollectionPage = {
  id: string;
  slug: string;
  name: string;
  welcome: string | null;
  intro: Intro;
  /** What every shared collection opens with. */
  letter: string | null;
  designs: LibraryItem[];
  resources: LibraryItem[];
  /** The notes on each item that has any, newest first. */
  notes: Record<string, Note[]>;
  types: { id: string; name: string }[];
};
