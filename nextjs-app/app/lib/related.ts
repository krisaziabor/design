import type { LibraryItem } from './library-types';

export type RelatedGroup = { key: string; label: string; items: LibraryItem[] };

export function hostOf(url: string | null) {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

/** Other items from the same site, then from each of its Collections. */
export function relatedFor(
  item: LibraryItem,
  pool: LibraryItem[],
  collections: { id: string; name: string }[],
  max = 9,
): RelatedGroup[] {
  const groups: RelatedGroup[] = [];
  const host = hostOf(item.url);
  if (host) {
    const same = pool.filter((it) => it.id !== item.id && it.thumb && hostOf(it.url) === host).slice(0, max);
    if (same.length) groups.push({ key: `host:${host}`, label: `More from ${host}`, items: same });
  }
  for (const cid of item.collectionIds.slice(0, 2)) {
    const c = collections.find((x) => x.id === cid);
    if (!c) continue;
    const shown = new Set(groups.flatMap((g) => g.items.map((it) => it.id)));
    const inC = pool.filter((it) => it.id !== item.id && it.thumb && !shown.has(it.id) && it.collectionIds.includes(cid)).slice(0, max);
    if (inC.length) groups.push({ key: `c:${cid}`, label: `Also in ${c.name}`, items: inC });
  }
  return groups;
}
