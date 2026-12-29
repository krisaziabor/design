'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import FilingEditor, { type Filing } from '@/app/components/library/FilingEditor';
import { toast } from '@/app/components/shell/toast';
import type { LibraryCollection, LibraryItem } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

const HEIGHT = 340;

const fromItem = (it: LibraryItem): Filing => ({ section: 'resources', typeId: null, resourceGroup: it.resourceGroup, collectionIds: it.collectionIds });

/** Saves where a resource is filed. Says so when it can't. */
export async function fileResource(id: string, body: { collectionIds?: string[]; resourceGroup?: string | null }) {
  const res = await fetch(`/api/items/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  if (res?.ok) return true;
  const j = await res?.json().catch(() => null);
  toast.error(j?.error ?? 'Couldn’t save where it’s filed. Try again.');
  return false;
}

/**
 * Where a resource is filed, at the end of its row: the projects and themes it's in, or
 * File… when it's in none. It opens a card to change them, and its group. Each change saves
 * at once; the list behind catches up when the card closes, so the row doesn't move away.
 */
export default function ResourceFiling({
  item,
  collections,
  onCollectionCreated,
}: {
  item: LibraryItem;
  collections: LibraryCollection[];
  onCollectionCreated: (c: LibraryCollection) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<'below' | 'above' | null>(null);
  /** What's been changed here, until the page has it too. */
  const [changed, setChanged] = useState<Filing | null>(null);
  const filing = changed ?? fromItem(item);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const saves = useRef<Promise<unknown>>(Promise.resolve());
  const dirty = useRef(false);

  const change = (next: Filing) => {
    const before = filing;
    setChanged(next);
    dirty.current = true;
    // One at a time, so the last change is the one that's kept.
    saves.current = saves.current.then(async () => {
      const ok = await fileResource(item.id, {
        ...(next.collectionIds !== before.collectionIds ? { collectionIds: next.collectionIds } : {}),
        ...(next.resourceGroup !== before.resourceGroup ? { resourceGroup: next.resourceGroup } : {}),
      });
      if (!ok) setChanged(before);
    });
  };

  const close = useCallback(() => {
    setOpen(null);
    if (!dirty.current) return;
    dirty.current = false;
    void saves.current.then(() => router.refresh());
  }, [router]);

  // The page has caught up.
  const saved = `${item.resourceGroup}|${item.collectionIds.join()}`;
  useEffect(() => setChanged(null), [saved]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) close();
    };
    // Finding a collection has its own Esc, which closes that first.
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      close();
      button.current?.focus();
    };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', key);
    };
  }, [open, close]);

  const names = filing.collectionIds.flatMap((id) => collections.find((c) => c.id === id)?.name ?? []);
  return (
    <div ref={wrap} className="relative w-[84px] shrink-0 sm:w-[148px]">
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open !== null}
        aria-label={names.length ? `${item.title}: in ${names.join(', ')}. Change where it’s filed` : `File ${item.title}`}
        title={names.length ? names.join(', ') : 'Add to a project or theme'}
        onClick={() => {
          if (open) return close();
          const r = button.current!.getBoundingClientRect();
          setOpen(r.bottom + HEIGHT > window.innerHeight && r.top > HEIGHT + 104 ? 'above' : 'below');
        }}
        className={`flex h-7 max-w-full items-center gap-1 rounded-box px-2 text-muted outline-none transition duration-150 ease-out hover:bg-black/[0.04] hover:text-ink focus-visible:bg-black/[0.04] focus-visible:opacity-100 ${
          open ? 'bg-black/[0.04] text-ink' : names.length ? '' : '[@media(hover:hover)]:opacity-0 group-hover/row:opacity-100'
        }`}
      >
        <span className="truncate">{names[0] ?? 'File…'}</span>
        {names.length > 1 && <span className="shrink-0 tabular-nums text-black/30">+{names.length - 1}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label={`Where ${item.title} is filed`}
            initial={{ opacity: 0, scale: 0.98, y: open === 'below' ? -4 : 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            style={{ transformOrigin: open === 'below' ? 'top right' : 'bottom right' }}
            className={`absolute right-0 z-30 w-[400px] max-w-[calc(100vw-32px)] rounded-[8px] border border-black/[0.08] bg-off-white p-3 text-ink shadow-[0_1px_2px_rgba(0,0,0,0.04),0_16px_40px_-16px_rgba(0,0,0,0.3)] ${
              open === 'below' ? 'top-[calc(100%+6px)]' : 'bottom-[calc(100%+6px)]'
            }`}
          >
            <FilingEditor value={filing} onChange={change} types={[]} collections={collections} onCollectionCreated={onCollectionCreated} idPrefix={`resource-${item.id}`} rows fixedSection startAdding />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
