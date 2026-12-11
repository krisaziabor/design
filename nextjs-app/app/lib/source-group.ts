import type { LibraryItem } from './library-types';

/**
 * Items saved from the same exact source (one post, one page) belong together: a post
 * with four images is saved as four items, and the grid shows them as one stack.
 *
 * The key is the source address with what doesn't change the source taken off: the
 * scheme, `www.`, a trailing slash, tracking and hash, X's /photo/2 and /video/1 suffixes,
 * and twitter.com spelled as x.com. Query strings are dropped except where they name the
 * thing itself (YouTube's ?v=).
 */
export function sourceKey(url: string | null): string | null {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
  } catch {
    return null;
  }
  let host = u.hostname.toLowerCase().replace(/^(www|mobile|m)\./, '');
  if (host === 'twitter.com') host = 'x.com';
  let path = u.pathname.replace(/\/+$/, '');
  if (host === 'x.com') path = path.replace(/\/(photo|video)\/\d+$/, '').replace(/^\/[^/]+\/status\//, '/i/status/');
  // Instagram links a post with or without the account in front: /name/p/ID and /p/ID.
  if (host === 'instagram.com') path = path.replace(/\/(comments|liked_by)$/, '').replace(/^\/[^/]+\/(p|reel)\//, '/$1/');
  const keep = host === 'youtube.com' && u.searchParams.get('v') ? `?v=${u.searchParams.get('v')}` : '';
  return `${host}${path}${keep}`;
}

export type Stacked = {
  /** One item per source, in the order the list first shows that source. */
  leads: LibraryItem[];
  /** Every item, with each stack's members together (the order the detail view walks). */
  expanded: LibraryItem[];
  /** Lead id → its stack, first saved first. Only stacks of two or more. */
  stacks: Map<string, LibraryItem[]>;
  /** Any member id → its lead id. */
  leadOf: Map<string, string>;
};

const added = (it: LibraryItem) => it.dateAdded ?? '';
const placeOf = (it: LibraryItem) => (typeof it.stackOrder === 'number' ? it.stackOrder : Number.POSITIVE_INFINITY);

/** A stack's order: the one you arranged, then (for anything not yet placed) the order saved. */
export const byStackOrder = (a: LibraryItem, b: LibraryItem) =>
  placeOf(a) - placeOf(b) || added(a).localeCompare(added(b)) || a.id.localeCompare(b.id);

/**
 * Fold items that share a source into stacks. The cover leads: the first in the order you
 * arranged, or else the first one saved, so a post reads in its own order.
 */
export function stackBySource(items: LibraryItem[]): Stacked {
  const byKey = new Map<string, LibraryItem[]>();
  for (const it of items) {
    const k = sourceKey(it.url);
    if (!k) continue;
    const g = byKey.get(k);
    if (g) g.push(it);
    else byKey.set(k, [it]);
  }
  const leads: LibraryItem[] = [];
  const expanded: LibraryItem[] = [];
  const stacks = new Map<string, LibraryItem[]>();
  const leadOf = new Map<string, string>();
  const placed = new Set<string>();
  for (const it of items) {
    const k = sourceKey(it.url);
    const group = k ? byKey.get(k)! : [it];
    if (group.length < 2) {
      leads.push(it);
      expanded.push(it);
      continue;
    }
    if (placed.has(k!)) continue;
    placed.add(k!);
    const ordered = [...group].sort(byStackOrder);
    leads.push(ordered[0]);
    expanded.push(...ordered);
    stacks.set(ordered[0].id, ordered);
    for (const m of ordered) leadOf.set(m.id, ordered[0].id);
  }
  return { leads, expanded, stacks, leadOf };
}
