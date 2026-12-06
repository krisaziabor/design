'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { LibraryItem } from '@/app/lib/library-types';
import { KIND_LABELS } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { formatDate, hostOf } from './LibraryList';

/** Larger rendition for the stage: Sanity resizes on the fly when the asset is an image. */
export function sizedThumb(item: LibraryItem, width: number) {
  if (!item.thumb) return null;
  return item.resizable ? item.thumb.replace(/([?&])w=\d+/, `$1w=${width}`) : item.thumb;
}

/**
 * The last few saved items, one at a time on a large stage, with elongated-dot progress.
 * Auto-advances (paused on hover); ← / → step through while it's active.
 */
export default function RecentReel({
  items,
  names,
  seconds,
  keyboardActive,
  onOpen,
}: {
  items: LibraryItem[];
  names: Map<string, string>;
  /** Auto-advance interval; 0 = off. */
  seconds: number;
  keyboardActive: boolean;
  onOpen: (id: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = items.length;
  const safeIndex = count ? Math.min(index, count - 1) : 0;
  const item = items[safeIndex];

  const go = (delta: number) => setIndex((i) => (i + delta + count) % count);

  useEffect(() => {
    if (!keyboardActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIndex((i) => (i + 1) % count);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIndex((i) => (i - 1 + count) % count);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [count, keyboardActive]);

  // Warm the next image so advancing never shows an empty stage.
  useEffect(() => {
    const next = items[(safeIndex + 1) % Math.max(count, 1)];
    const src = next && sizedThumb(next, 1600);
    if (src) new Image().src = src;
  }, [items, safeIndex, count]);

  if (!item) return null;
  const src = sizedThumb(item, 1600);
  const category = item.categoryId ? names.get(item.categoryId) : null;
  const host = hostOf(item.url);

  return (
    <section
      className="mb-10 grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label="Recently saved"
    >
      <button
        type="button"
        onClick={() => onOpen(item.id)}
        className="relative h-[min(62vh,640px)] overflow-hidden bg-well outline-none"
        style={{ borderRadius: 'var(--tile-radius, 4px)' }}
        aria-label={`Open ${item.title}`}
      >
        <AnimatePresence initial={false} mode="popLayout">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <motion.img
              key={item.id}
              src={src}
              alt=""
              draggable={false}
              className="absolute inset-0 h-full w-full object-contain"
              initial={{ opacity: 0, scale: 1.015 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: DURATION.standard, ease: EASE_OUT }}
            />
          ) : (
            <motion.span key={item.id} className="absolute inset-0 flex items-center justify-center text-muted">
              {item.fileType.toUpperCase()}
            </motion.span>
          )}
        </AnimatePresence>
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ borderRadius: 'var(--tile-radius, 4px)', boxShadow: 'inset 0 0 0 1px rgba(0,0,0,var(--tile-border,0.07))' }}
        />
      </button>

      <div className="flex flex-col justify-between gap-6 min-w-0">
        <AnimatePresence mode="wait" initial={false}>
          <motion.dl
            key={item.id}
            className="flex flex-col gap-3"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -2 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          >
            <div>
              <dt className="sr-only">Title</dt>
              <dd className="font-content text-ink line-clamp-3">{item.title}</dd>
            </div>
            <Meta label="Saved" value={formatDate(item.dateAdded)} />
            {category && <Meta label="Category" value={category} />}
            <Meta label="Type" value={KIND_LABELS[item.kind]} />
            {host && <Meta label="Source" value={host} />}
          </motion.dl>
        </AnimatePresence>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Recent items">
            {items.map((it, i) => {
              const active = i === safeIndex;
              return (
                <button
                  key={it.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Item ${i + 1}`}
                  onClick={() => setIndex(i)}
                  className="group relative h-4 flex items-center"
                >
                  <motion.span
                    className="relative block h-1.5 overflow-hidden rounded-full bg-black/[0.12] group-hover:bg-black/[0.22]"
                    animate={{ width: active ? 28 : 6 }}
                    transition={{ duration: DURATION.standard, ease: EASE_OUT }}
                  >
                    {active && (
                      <span
                        key={`${it.id}-${seconds}`}
                        className="absolute inset-0 origin-left bg-ink/70"
                        style={
                          seconds > 0
                            ? {
                                animation: `reel-fill ${seconds}s linear forwards`,
                                animationPlayState: paused ? 'paused' : 'running',
                              }
                            : undefined
                        }
                        onAnimationEnd={() => go(1)}
                      />
                    )}
                  </motion.span>
                </button>
              );
            })}
          </div>
          <span className="tabular-nums text-muted">
            {safeIndex + 1} / {count}
          </span>
        </div>
      </div>
    </section>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <dt className="w-[72px] shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 truncate text-ink">{value}</dd>
    </div>
  );
}
