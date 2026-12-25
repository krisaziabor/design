import type { LibraryItem } from './library-types';
import type { Stacked } from './source-group';

/**
 * The library in random order. The order comes from a short seed kept in the address
 * (?shuffle=k3x9a), so going back, reloading and an item's full page all keep it.
 */
export const newSeed = () => Math.random().toString(36).slice(2, 7).padEnd(5, '0');

export const readSeed = (v: string | null | undefined) => (v && /^[a-z0-9]{1,12}$/.test(v) ? v : null);

/** Where an item lands for this seed: the same every time, and unrelated to its neighbours. */
function rank(seed: string, id: string) {
  let h = 2166136261;
  for (const c of `${seed}:${id}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Shuffles whole stacks, so items from one source stay together and in their own order. */
export function shuffleStacked({ leads, stacks }: Pick<Stacked, 'leads' | 'stacks'>, seed: string): { leads: LibraryItem[]; expanded: LibraryItem[] } {
  const ranks = new Map(leads.map((it) => [it.id, rank(seed, it.id)]));
  const order = [...leads].sort((a, b) => ranks.get(a.id)! - ranks.get(b.id)! || a.id.localeCompare(b.id));
  return { leads: order, expanded: order.flatMap((it) => stacks.get(it.id) ?? [it]) };
}
