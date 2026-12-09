import type { ItemKind } from './library-types';

/** A search kept for later: the words, the pills that were on, and Claude's picks if it was asked. */
export type SavedSearch = {
  key: string;
  name: string;
  query: string;
  type: string | null;
  collection: string | null;
  kind: ItemKind | null;
  /** Claude's picks when saved, so they come back without asking again. */
  picks: { id: string; reason: string }[];
  savedAt: string;
};

export const MAX_SAVED_SEARCHES = 40;

/** Same words and same pills: the same search. */
export const sameSearch = (a: Pick<SavedSearch, 'query' | 'type' | 'collection' | 'kind'>, b: Pick<SavedSearch, 'query' | 'type' | 'collection' | 'kind'>) =>
  a.query.trim().toLowerCase() === b.query.trim().toLowerCase() &&
  (a.type ?? null) === (b.type ?? null) &&
  (a.collection ?? null) === (b.collection ?? null) &&
  (a.kind ?? null) === (b.kind ?? null);
