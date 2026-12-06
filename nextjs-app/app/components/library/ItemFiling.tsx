'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { LibraryCollection, LibraryItem, LibraryTypeDef } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import FilingEditor, { type Filing } from './FilingEditor';

type Status = 'idle' | 'saving' | 'saved' | 'error';

/** Edit an item's title, Type and Collections from the detail view. Saves on each change. */
export default function ItemFiling({
  item,
  types,
  collections,
  onCollectionCreated,
  onSaved,
}: {
  item: LibraryItem;
  types: LibraryTypeDef[];
  collections: LibraryCollection[];
  onCollectionCreated: (c: LibraryCollection) => void;
  onSaved: (movedToResources: boolean) => void;
}) {
  const [filing, setFiling] = useState<Filing>(() => fromItem(item));
  const [title, setTitle] = useState(item.title);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const savedTimer = useRef<number>();

  // Reset when moving to another item.
  useEffect(() => {
    setFiling(fromItem(item));
    setTitle(item.title);
    setStatus('idle');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);

  async function save(body: Record<string, unknown>, movedToResources = false) {
    setStatus('saving');
    setError(null);
    window.clearTimeout(savedTimer.current);
    try {
      const res = await fetch(`/api/items/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not save');
      setStatus('saved');
      savedTimer.current = window.setTimeout(() => setStatus('idle'), 1400);
      onSaved(movedToResources);
    } catch (e) {
      setStatus('error');
      setError(e instanceof Error ? e.message : 'Could not save');
    }
  }

  function change(next: Filing) {
    const prev = filing;
    setFiling(next);
    const body: Record<string, unknown> = {};
    if (next.section !== prev.section) body.section = next.section;
    if (next.section === 'library' && next.typeId !== prev.typeId) body.typeId = next.typeId;
    if (next.section === 'resources') {
      if (!next.resourceGroup) return; // wait for a group
      if (next.resourceGroup !== prev.resourceGroup || next.section !== prev.section) body.resourceGroup = next.resourceGroup;
    }
    if (next.collectionIds.join() !== prev.collectionIds.join()) body.collectionIds = next.collectionIds;
    if (Object.keys(body).length) save(body, next.section === 'resources' && prev.section !== 'resources');
  }

  function commitTitle() {
    const t = title.trim();
    if (!t || t === item.title) {
      setTitle(item.title);
      return;
    }
    save({ title: t });
  }

  return (
    <section className="flex flex-col gap-2 text-[14px] leading-[1.4] text-ink">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-content italic text-muted">Filed under</p>
        <AnimatePresence mode="popLayout" initial={false}>
          {status !== 'idle' && (
            <motion.span
              key={status}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: DURATION.fast, ease: EASE_OUT }}
              className={status === 'error' ? 'text-accent' : 'text-muted'}
            >
              {status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : error}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={commitTitle}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            setTitle(item.title);
            requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
          }
        }}
        aria-label="Title"
        spellCheck={false}
        className="w-full bg-transparent font-content focus:outline-none rounded-[2px] -mx-1 px-1 hover:bg-off-white-dark/60 focus:bg-off-white-dark/60 transition-colors duration-150 ease-out"
      />
      <FilingEditor
        idPrefix={`item-${item.id}`}
        value={filing}
        onChange={change}
        types={types}
        collections={collections}
        onCollectionCreated={onCollectionCreated}
      />
    </section>
  );
}

function fromItem(item: LibraryItem): Filing {
  return {
    section: 'library',
    typeId: item.typeId,
    resourceGroup: null,
    collectionIds: item.collectionIds,
  };
}
