'use client';

import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import type { SharedImage, SharedResult } from '@/app/lib/share-types';

const bar = 'h-8 shrink-0 rounded-box px-2 leading-8 text-muted transition-colors duration-150 ease-out hover:text-ink disabled:opacity-30';

/** One result filling the screen. Arrow keys step through them as laid out; Esc closes. */
export default function Enlarged({
  results,
  openKey,
  onOpen,
  src,
}: {
  results: SharedResult[];
  openKey: string | null;
  onOpen: (key: string | null) => void;
  src: (image: SharedImage, w: number) => string;
}) {
  const index = openKey ? results.findIndex((r) => r.key === openKey) : -1;
  const live = index >= 0 ? results[index] : null;
  const isOpen = Boolean(live);
  const closeRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // The page behind holds still, and focus goes back to the picture that was pressed.
  useEffect(() => {
    if (!isOpen) return;
    const from = document.activeElement as HTMLElement | null;
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.documentElement.style.overflow = overflow;
      from?.focus({ preventScroll: true });
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpen(null);
      else if (e.key === 'ArrowRight' && index < results.length - 1) onOpen(results[index + 1].key);
      else if (e.key === 'ArrowLeft' && index > 0) onOpen(results[index - 1].key);
      else if (e.key === 'Tab') {
        const stops = boxRef.current?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)');
        if (!stops?.length) return;
        const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
        if (document.activeElement !== edge && boxRef.current?.contains(document.activeElement)) return;
        e.preventDefault();
        (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, index, results, onOpen]);

  return (
    <AnimatePresence>
      {live && (
        <motion.div
          ref={boxRef}
          role="dialog"
          aria-modal
          aria-label={live.title ?? 'Picture'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          className="fixed inset-0 z-50 flex flex-col bg-[rgb(var(--paper))]"
          onClick={(e) => {
            if (e.target === e.currentTarget) onOpen(null);
          }}
        >
          <div className="flex h-14 shrink-0 items-center gap-1 px-3 md:px-6">
            <span className="mr-auto tabular-nums text-muted">
              {index + 1} / {results.length}
            </span>
            <button type="button" className={bar} disabled={index === 0} onClick={() => onOpen(results[index - 1].key)} aria-label="Previous">
              ←
            </button>
            <button type="button" className={bar} disabled={index === results.length - 1} onClick={() => onOpen(results[index + 1].key)} aria-label="Next">
              →
            </button>
            <button ref={closeRef} type="button" className={bar} onClick={() => onOpen(null)}>
              Close
            </button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-5 px-5 pb-6 md:flex-row md:gap-10 md:px-10">
            <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={live.key} src={src(live.image, 2000)} alt={live.title ?? ''} className="max-h-full max-w-full rounded-[4px] object-contain" />
            </div>
            <div className="flex max-h-[34dvh] shrink-0 flex-col gap-2 overflow-y-auto md:max-h-full md:w-[320px] md:self-center">
              {live.title && (
                <p>
                  {live.title}
                  {live.maker && <span className="text-muted">, {live.maker}</span>}
                </p>
              )}
              {live.note && <p className="font-content text-[17px] leading-[1.55]">{live.note}</p>}
              {(live.original || live.page) && (
                <p className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-muted">
                  {live.original && (
                    <a href={live.original} target="_blank" rel="noopener noreferrer" className="transition-colors duration-150 ease-out hover:text-ink">
                      Original ↗
                    </a>
                  )}
                  {live.page && (
                    <a href={live.page.href} target="_blank" rel="noopener noreferrer" className="transition-colors duration-150 ease-out hover:text-ink">
                      Open on {live.page.label} ↗
                    </a>
                  )}
                </p>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
