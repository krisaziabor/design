'use client';

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import type { MobbinPlatform, MobbinResult, MobbinSearch } from '@/app/lib/mobbin-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

export function gridCols(platform: MobbinPlatform) {
  // Row order, so screens read left to right in Mobbin's ranking. Screens on one platform share a shape.
  return platform === 'ios' ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 items-start' : 'grid grid-cols-1 sm:grid-cols-2 items-start';
}

/** Screens of one search; `incoming` adds shimmering slots for screens still being saved. */
export function ResultGrid({
  results,
  platform,
  incoming = 0,
  onOpen,
  onSave,
}: {
  results: MobbinResult[];
  platform: MobbinPlatform;
  incoming?: number;
  onOpen: (key: string) => void;
  onSave: (r: MobbinResult) => void;
}) {
  return (
    <div className={`${gridCols(platform)} gap-x-3 gap-y-5`}>
      {results.map((r) => (
        <motion.figure
          key={r.key}
          layout="position"
          initial={{ opacity: 0, y: 6, filter: 'blur(2px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: DURATION.standard, ease: EASE_OUT }}
          className="group relative min-w-0"
        >
          <button
            type="button"
            onClick={() => onOpen(r.key)}
            className="block w-full overflow-hidden rounded-[6px] bg-off-white-dark shadow-[0_0_0_1px_rgba(0,0,0,0.05)]"
            style={{ aspectRatio: r.aspect ?? undefined }}
            aria-label={`View ${r.appName} screen`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {r.thumb && <img src={r.thumb} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />}
          </button>
          <figcaption className="mt-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-ink/80">{r.appName}</span>
              <SaveButton r={r} onSave={() => onSave(r)} />
            </div>
            {r.note && <p className="mt-0.5 line-clamp-3 font-content text-[13px] leading-[1.4] text-muted">{r.note}</p>}
          </figcaption>
        </motion.figure>
      ))}
      {Array.from({ length: Math.max(0, incoming) }).map((_, i) => (
        <div key={`slot-${i}`} className="relative overflow-hidden rounded-[6px] bg-off-white-dark" style={{ aspectRatio: platform === 'ios' ? '9 / 19.5' : '16 / 10' }}>
          <div className="ingest-shimmer absolute inset-0" />
        </div>
      ))}
    </div>
  );
}

export function SaveButton({ r, onSave, solid }: { r: MobbinResult; onSave: () => void; solid?: boolean }) {
  const pending = r.savedElementId === 'pending';
  const saved = Boolean(r.savedElementId) && !pending;
  if (saved) {
    return (
      <Link
        href={`/elements/${r.savedElementId}`}
        className="h-7 shrink-0 rounded-box px-2 leading-7 text-muted transition-colors duration-150 ease-out hover:text-ink"
        onClick={(e) => e.stopPropagation()}
      >
        In library ✓
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onSave();
      }}
      disabled={pending}
      className={`h-7 shrink-0 rounded-box px-2 transition-[color,background-color,opacity] duration-150 ease-out active:scale-[0.98] disabled:opacity-50 ${
        solid ? 'bg-ink text-off-white' : 'text-muted hover:text-ink focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100'
      }`}
    >
      {pending ? 'Saving…' : solid ? 'Save to library' : 'Save'}
    </button>
  );
}

export function Lightbox({
  results,
  searches,
  openKey,
  setOpenKey,
  onSave,
}: {
  results: MobbinResult[];
  searches: MobbinSearch[];
  openKey: string | null;
  setOpenKey: (k: string | null) => void;
  onSave: (r: MobbinResult) => void;
}) {
  const index = openKey ? results.findIndex((r) => r.key === openKey) : -1;
  const live = index >= 0 ? results[index] : null;
  const search = live ? searches.find((s) => s.key === live.searchKey) : null;

  const saveRef = useRef(onSave);
  saveRef.current = onSave;
  useEffect(() => {
    if (!live) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpenKey(null);
      } else if (e.key === 'ArrowRight' && index < results.length - 1) setOpenKey(results[index + 1].key);
      else if (e.key === 'ArrowLeft' && index > 0) setOpenKey(results[index - 1].key);
      else if (e.key === 's' && !e.metaKey && !e.ctrlKey) saveRef.current(live);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [live, index, results, setOpenKey]);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {live && (
        <motion.div
          key="lightbox"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          className="fixed inset-0 z-50 flex flex-col bg-off-white/95 text-[14px] leading-[1.5] text-ink backdrop-blur-sm"
          onClick={() => setOpenKey(null)}
        >
          <div className="flex h-14 shrink-0 items-center justify-between gap-4 px-4 md:px-6" onClick={(e) => e.stopPropagation()}>
            <span className="min-w-0 truncate">
              {live.appName}
              <span className="ml-2 tabular-nums text-muted">
                {index + 1} / {results.length}
              </span>
              {search && <span className="ml-2 text-muted">· {search.query}</span>}
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {live.sourceUrl && (
                <a
                  href={live.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-7 rounded-box px-2 leading-7 text-muted transition-colors duration-150 ease-out hover:text-ink"
                >
                  Original ↗
                </a>
              )}
              <a
                href={live.mobbinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-7 rounded-box px-2 leading-7 text-muted transition-colors duration-150 ease-out hover:text-ink"
              >
                {live.source === 'arena' ? 'Open on Are.na ↗' : 'Open on Mobbin ↗'}
              </a>
              <SaveButton r={live} onSave={() => onSave(live)} solid />
              <button type="button" onClick={() => setOpenKey(null)} className="h-7 rounded-box px-2 text-muted hover:text-ink" aria-label="Close">
                Esc
              </button>
            </span>
          </div>
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4 pb-4 md:px-8 md:pb-6">
            {live.full && (
              <motion.img
                key={live.key}
                src={live.full}
                alt={`${live.appName} screen`}
                initial={{ opacity: 0, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: DURATION.standard, ease: EASE_OUT }}
                onClick={(e) => e.stopPropagation()}
                className={`${live.note ? 'max-h-[calc(100dvh-9rem)]' : 'max-h-[calc(100dvh-5.5rem)]'} max-w-full rounded-[8px] object-contain shadow-[0_8px_40px_rgba(0,0,0,0.12),0_0_0_1px_rgba(0,0,0,0.05)]`}
              />
            )}
            {live.note && (
              <p className="max-w-[560px] text-center font-content italic text-muted" onClick={(e) => e.stopPropagation()}>
                {live.note}
              </p>
            )}
            {live.context && (
              <p className="-mt-2 max-w-[560px] text-center text-black/35" onClick={(e) => e.stopPropagation()}>
                Found in {live.context}
              </p>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
