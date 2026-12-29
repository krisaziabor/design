'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { hostOf } from '@/app/lib/related';
import type { LibraryItem } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { FootnoteNumber } from './Footnote';

const OPEN_MS = 90;
/** Long enough to reach the card from the words. */
const CLOSE_MS = 140;
const GAP = 8;
const EDGE = 8;

type At = { id: string; rect: { left: number; top: number; bottom: number; width: number } };

/** The line of a link the pointer is on: words can wrap. */
const lineAt = (el: HTMLElement, y: number | null) => {
  const lines = [...el.getClientRects()];
  return (y === null ? undefined : lines.find((r) => y >= r.top && y <= r.bottom)) ?? lines[0] ?? el.getBoundingClientRect();
};

/**
 * An item's picture beside the words that lead to it, while they're pointed at. It's the
 * picture and its number, and pressing it opens the item. On a touch screen there's nothing to point
 * with, so the words open it straight away.
 */
export function usePeek(byId: Map<string, LibraryItem>, notes: Map<string, number>, onOpen: (id: string) => void) {
  const [at, setAt] = useState<At | null>(null);
  const timer = useRef<number>(undefined);

  const show = useCallback((el: HTMLElement, id: string, y: number | null = null) => {
    if (!window.matchMedia('(hover: hover)').matches) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const r = lineAt(el, y);
      setAt({ id, rect: { left: r.left, top: r.top, bottom: r.bottom, width: r.width } });
    }, OPEN_MS);
  }, []);
  const hide = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAt(null), CLOSE_MS);
  }, []);
  const close = useCallback(() => {
    window.clearTimeout(timer.current);
    setAt(null);
  }, []);

  useEffect(() => {
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.clearTimeout(timer.current);
    };
  }, [close]);

  const item = at ? byId.get(at.id) ?? null : null;
  const card = (
    <PeekCard
      at={item && at}
      item={item}
      note={item ? notes.get(item.id) : undefined}
      onKeep={() => window.clearTimeout(timer.current)}
      onLeave={hide}
      onOpen={() => {
        if (at) onOpen(at.id);
        close();
      }}
    />
  );
  return { peeking: item?.id ?? null, show, hide, close, card };
}

function PeekCard({ at, item, note, onKeep, onLeave, onOpen }: { at: At | null; item: LibraryItem | null; note?: number; onKeep: () => void; onLeave: () => void; onOpen: () => void }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  let place: { left: number; top: number; width: number; height: number; below: boolean } | null = null;
  if (at && item) {
    const aspect = item.thumb ? Math.min(2.2, Math.max(0.6, item.aspect ?? 4 / 3)) : 0;
    // About the same area whatever its shape, so a tall phone screen isn't a tower.
    const width = aspect ? Math.round(Math.min(280, Math.max(150, Math.sqrt(48_000 * aspect)))) : 200;
    const height = aspect ? Math.round(width / aspect) : 36;
    const below = at.rect.top - height - GAP < EDGE;
    place = {
      width,
      height,
      below,
      left: Math.min(window.innerWidth - width - EDGE, Math.max(EDGE, at.rect.left + at.rect.width / 2 - width / 2)),
      top: below ? at.rect.bottom + GAP : at.rect.top - height - GAP,
    };
  }

  return createPortal(
    <AnimatePresence>
      {place && item && (
        <motion.button
          key={item.id}
          type="button"
          // The words themselves are what the keyboard reaches.
          tabIndex={-1}
          aria-hidden
          onPointerEnter={onKeep}
          onPointerLeave={onLeave}
          onClick={onOpen}
          initial={{ opacity: 0, scale: 0.96, y: place.below ? -4 : 4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.1 } }}
          transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          style={{ left: place.left, top: place.top, width: place.width, height: place.height, transformOrigin: place.below ? 'top' : 'bottom' }}
          className="fixed z-[45] block overflow-hidden rounded-tile bg-well text-[14px] text-muted shadow-[0_0_0_1px_rgb(var(--tint)/0.08),0_16px_40px_-16px_rgba(0,0,0,0.35)]"
        >
          {item.thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.thumb} alt="" draggable={false} className={`h-full w-full ${item.fileType === 'svg' ? 'object-contain p-4' : 'object-cover'}`} />
          ) : (
            <span className="block truncate px-2.5 text-left font-content">{hostOf(item.url) ?? item.title}</span>
          )}
          {note !== undefined && (
            <span className="absolute right-1.5 top-1.5">
              <FootnoteNumber n={note} lit />
            </span>
          )}
        </motion.button>
      )}
    </AnimatePresence>,
    document.body,
  );
}
