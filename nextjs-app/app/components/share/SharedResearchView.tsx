'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { gridCols } from '@/app/components/mobbin/MobbinResults';
import { sourceList } from '@/app/lib/mobbin-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import type { SharedImage, SharedResearch, SharedResult } from '@/app/lib/share-types';

/**
 * A research page as a visitor sees it: read, not worked in. Everything it draws comes from
 * `research`, so its look can change here without touching what a link may show.
 */
export default function SharedResearchView({ research, media, hoursLeft }: { research: SharedResearch; media: string; hoursLeft: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const all = useMemo(() => research.sections.flatMap((x) => x.searches.flatMap((s) => s.results)), [research]);
  const src = (image: SharedImage, w: number) => `${media}/${image.file}?w=${w}&fit=max&auto=format&q=90`;
  const { brief } = research;

  return (
    <MotionConfig reducedMotion="user">
      <article className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-14 px-5 pb-16 pt-12 md:px-10 md:pt-20">
        <header className="flex max-w-[720px] flex-col gap-5">
          <div className="flex flex-col gap-2">
            <h1 className="font-content text-[30px] leading-[1.15] md:text-[40px]">{research.title}</h1>
            <p className="text-muted">
              {research.count} {research.count === 1 ? 'reference' : 'references'}
              {research.sources.length > 0 && ` from ${sourceList(research.sources)}`}
            </p>
          </div>
          {brief && (
            <section aria-label="The brief" className="flex flex-col gap-3 border-l border-hairline pl-4">
              {brief.from.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {brief.from.map((f) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={f.key} src={src(f.image, 480)} alt={f.title} className="h-28 max-w-[240px] rounded-[4px] bg-well object-cover object-top" style={{ aspectRatio: f.image.aspect }} />
                  ))}
                </div>
              )}
              {brief.text && <p className="whitespace-pre-line text-[15px] leading-[1.55] text-muted">{brief.text}</p>}
            </section>
          )}
          {research.summary && <p className="whitespace-pre-line font-content text-[18px] leading-[1.6]">{research.summary}</p>}
        </header>

        {research.sections.map((x) => (
          <section key={x.key} className="flex flex-col gap-8">
            {x.trait && <h2 className="max-w-[720px] font-content text-[22px] leading-[1.35]">{x.trait}</h2>}
            {x.searches.map((s) => {
              const Heading = x.trait ? 'h3' : 'h2';
              return (
                <div key={s.key} className="flex flex-col gap-4">
                  <Heading className="border-t border-hairline pt-3">
                    {s.query} <span className="ml-1 text-muted">{s.where}</span>
                  </Heading>
                  <div className={`${gridCols(s.platform, s.small)} gap-x-4 gap-y-8`}>
                    {s.results.map((r) => (
                      <figure key={r.key} className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setOpen(r.key)}
                          aria-label={`Enlarge ${r.title}`}
                          className="block w-full overflow-hidden rounded-[4px] bg-well shadow-[0_0_0_1px_rgba(0,0,0,0.05)] transition-opacity duration-150 ease-out hover:opacity-90"
                          style={{ aspectRatio: r.image.aspect }}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={src(r.image, 1200)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                        </button>
                        <figcaption className="mt-2 flex flex-col gap-1">
                          <Name r={r} />
                          {r.note && <p className="font-content leading-[1.45] text-muted">{r.note}</p>}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                </div>
              );
            })}
          </section>
        ))}

        <p className="text-muted">
          Here for about {hoursLeft} more {hoursLeft === 1 ? 'hour' : 'hours'}, in this browser only.
        </p>
      </article>
      <Enlarged results={all} openKey={open} onOpen={setOpen} src={src} />
    </MotionConfig>
  );
}

function Name({ r }: { r: SharedResult }) {
  return (
    <p className="min-w-0 truncate">
      {r.title}
      {r.maker && <span className="text-muted">, {r.maker}</span>}
    </p>
  );
}

const bar = 'h-8 shrink-0 rounded-box px-2 leading-8 text-muted transition-colors duration-150 ease-out hover:text-ink disabled:opacity-30';

/** One result filling the screen. Arrow keys step through them as laid out; Esc closes. */
function Enlarged({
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
          aria-label={live.title}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          className="fixed inset-0 z-50 flex flex-col bg-off-white"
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
              <img key={live.key} src={src(live.image, 2000)} alt={live.title} className="max-h-full max-w-full rounded-[4px] object-contain" />
            </div>
            <div className="flex max-h-[34dvh] shrink-0 flex-col gap-2 overflow-y-auto md:max-h-full md:w-[320px] md:self-center">
              <p>
                {live.title}
                {live.maker && <span className="text-muted">, {live.maker}</span>}
              </p>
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
