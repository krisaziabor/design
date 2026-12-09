'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '@/app/components/shell/toast';
import { MAX_SAVED_SEARCHES, type SavedSearch } from './saved-searches';

/**
 * The owner's saved searches (kept in Sanity). Changes show at once and save in the
 * background. Every save sends the whole list, so changes wait for it to load first.
 */
export function useSavedSearches() {
  const [searches, setSearches] = useState<SavedSearch[]>([]);
  const current = useRef<SavedSearch[]>([]);
  const loaded = useRef<Promise<void> | null>(null);

  const set = (next: SavedSearch[]) => {
    current.current = next;
    setSearches(next);
  };

  useEffect(() => {
    loaded.current = fetch('/api/saved-searches')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((d) => set(Array.isArray(d.searches) ? d.searches : []))
      .catch(() => {
        // Without the list, a save would overwrite it: leave it unloaded.
        loaded.current = Promise.reject(new Error('Saved searches didn’t load. Reload the page and try again.'));
        loaded.current.catch(() => {});
      });
  }, []);

  /** Applies `change` to the loaded list and saves it. Resolves false if that failed. */
  const write = useCallback(async (change: (list: SavedSearch[]) => SavedSearch[] | null, failMessage: string) => {
    try {
      await loaded.current;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : failMessage);
      return false;
    }
    const prev = current.current;
    const next = change(prev);
    if (!next) return false;
    set(next);
    try {
      const r = await fetch('/api/saved-searches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ searches: next }),
      });
      if (!r.ok) throw new Error();
      return true;
    } catch {
      set(prev);
      toast.error(failMessage);
      return false;
    }
  }, []);

  /** Adds a search, or replaces the one with the same key. */
  const save = useCallback(
    (s: SavedSearch) =>
      write((list) => {
        const rest = list.filter((x) => x.key !== s.key);
        if (rest.length >= MAX_SAVED_SEARCHES) {
          toast(`You can keep up to ${MAX_SAVED_SEARCHES} searches. Remove one first.`);
          return null;
        }
        // Updating one keeps its place; a new one goes first.
        return rest.length < list.length ? list.map((x) => (x.key === s.key ? s : x)) : [s, ...list];
      }, 'Couldn’t save the search'),
    [write],
  );

  const remove = useCallback((key: string) => write((list) => list.filter((x) => x.key !== key), 'Couldn’t remove the search'), [write]);

  return useMemo(() => ({ searches, save, remove }), [searches, save, remove]);
}
