'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from '@/app/components/shell/toast';

export const MAX_PINS = 5;

/** The owner's pinned items (kept in Sanity), with a toggle that saves right away. */
export function usePins() {
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);

  useEffect(() => {
    fetch('/api/pins')
      .then((r) => r.json())
      .then((d) => setPinnedIds(Array.isArray(d.pinnedIds) ? d.pinnedIds : []))
      .catch(() => {});
  }, []);

  const togglePin = useCallback(
    (id: string) => {
      const isPinned = pinnedIds.includes(id);
      if (!isPinned && pinnedIds.length >= MAX_PINS) {
        toast(`Up to ${MAX_PINS} items can be pinned.`);
        return;
      }
      const next = isPinned ? pinnedIds.filter((x) => x !== id) : [...pinnedIds, id];
      const prev = pinnedIds;
      setPinnedIds(next);
      fetch('/api/pins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinnedIds: next }),
      })
        .then((r) => {
          if (!r.ok) throw new Error();
        })
        .catch(() => {
          setPinnedIds(prev);
          toast.error('Couldn’t save the pin');
        });
    },
    [pinnedIds],
  );

  return { pinnedIds, togglePin };
}
