import type { LibraryItem } from './library-types';

/**
 * What a collection page says and how it's laid out, for the owner's page and the shared
 * one alike. Runs on both sides, so nothing here reads or writes.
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

// ── Designs and resources on one page ──

/**
 * together: the designs, then the resources as a list under them
 * tabs:     one or the other
 * mixed:    one grid, newest first, that can be narrowed to either
 */
export const COLLECTION_LAYOUTS = ['together', 'tabs', 'mixed'] as const;
export type CollectionLayout = (typeof COLLECTION_LAYOUTS)[number];
export const COLLECTION_LAYOUT_LABELS: Record<CollectionLayout, string> = { together: 'Together', tabs: 'Tabs', mixed: 'Mixed' };
export const isCollectionLayout = (x: unknown): x is CollectionLayout => COLLECTION_LAYOUTS.includes(x as CollectionLayout);

/** Which half of the collection is asked for; null is whatever the layout opens on. */
export type Show = 'designs' | 'resources' | null;

/**
 * What goes in the grid and what goes in the list. Type and kind are for designs, so
 * while either is chosen (`narrowed`) resources are only there when asked for.
 */
export function arrange({
  layout,
  show,
  designs,
  resources,
  narrowed,
}: {
  layout: CollectionLayout;
  show: Show;
  designs: LibraryItem[];
  resources: LibraryItem[];
  narrowed: boolean;
}): { grid: LibraryItem[]; list: LibraryItem[]; /** Which pill is on, when there are pills. */ active: 'all' | 'designs' | 'resources' | null } {
  const both = designs.length > 0 && resources.length > 0;
  if (layout === 'together' || !both) return { grid: designs, list: narrowed ? [] : resources, active: null };
  if (layout === 'tabs') return show === 'resources' ? { grid: [], list: resources, active: 'resources' } : { grid: designs, list: [], active: 'designs' };
  if (show === 'designs') return { grid: designs, list: [], active: 'designs' };
  if (show === 'resources') return { grid: resources, list: [], active: 'resources' };
  const grid = [...designs, ...resources].sort((a, b) => (b.dateAdded ?? '').localeCompare(a.dateAdded ?? ''));
  return { grid, list: [], active: 'all' };
}

// ── Words ──

export const WELCOME = 'Welcome to my design library';
export const MAX_WELCOME = 400;
export const MAX_FOOTER = 1200;

/** Projects carry “(project)” when a theme has the same name; that's for the sidebar only. */
export const collectionTitle = (name: string) => name.replace(/ \(project\)$/, '');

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
  footer: string | null;
  layout: CollectionLayout;
  designs: LibraryItem[];
  resources: LibraryItem[];
  types: { id: string; name: string }[];
};
