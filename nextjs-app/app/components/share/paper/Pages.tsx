'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { PaperSettings } from '@/app/lib/paper';
import type { SharedResearch, SharedResult, SharedSearch } from '@/app/lib/share-types';
import { Brief, Caption, Colophon, Found, hasBrief, isTall, Method, noted, PaperContext, Picture, SearchHead, TEXT, Title, type Paper } from './parts';
import Sheet from './Sheet';

/** How a page of small pictures is divided, across and down. */
const SMALL = { tall: [6, 2], wide: [4, 3] };
const [NOTED_W, SMALL_W] = [1200, 700];

/** `pictures` are what it shows and how wide, so they can be fetched before it's turned to. */
type Page = { key: string; search?: string; pictures?: [SharedResult, number][]; node: React.ReactNode };

function pagesOf(research: SharedResearch, paper: PaperSettings): Page[] {
  const pages: Page[] = [
    {
      key: 'opening',
      node: (
        <div className="flex flex-col gap-10">
          <Title research={research} />
          <Brief research={research} />
          {!hasBrief(research) && <Method research={research} />}
        </div>
      ),
    },
  ];
  if (hasBrief(research) || research.summary)
    pages.push({
      key: 'method',
      node: (
        <div className="flex flex-col gap-10">
          {hasBrief(research) && <Method research={research} />}
          {research.summary && <Found summary={research.summary} />}
        </div>
      ),
    });
  for (const x of research.sections) {
    for (const s of x.searches) {
      const { across, count } = noted(s, paper);
      const first = s.results.slice(0, count);
      pages.push({
        key: s.key,
        search: s.key,
        pictures: first.map((r) => [r, NOTED_W]),
        node: <SearchPage trait={x.trait} s={s} results={first} across={across} w={NOTED_W} notes />,
      });
      const [cols, rows] = isTall(s) ? SMALL.tall : SMALL.wide;
      // Shared out evenly, so no page is left with one or two.
      const left = s.results.length - count;
      const each = Math.ceil(left / Math.ceil(left / (cols * rows)));
      for (let i = count; i < s.results.length; i += each) {
        const results = s.results.slice(i, i + each);
        pages.push({
          key: `${s.key}-${i}`,
          search: s.key,
          pictures: results.map((r) => [r, SMALL_W]),
          node: <SearchPage trait={x.trait} s={s} results={results} across={cols} w={SMALL_W} />,
        });
      }
    }
  }
  return pages;
}

/**
 * One search, or more of it: what it was after, then its pictures. Each row is as tall as
 * its tallest picture could be at full width, or shares what's left of the page, so
 * neighbours keep one height however long their notes are.
 */
function SearchPage({ trait, s, results, across, w, notes = false }: { trait: string | null; s: SharedSearch; results: SharedResult[]; across: number; w: number; notes?: boolean }) {
  const gap = notes ? 24 : 12;
  const rows: string[] = [];
  for (let i = 0; i < results.length; i += across) {
    const narrowest = Math.min(...results.slice(i, i + across).map((r) => r.image.aspect));
    rows.push(`minmax(0, calc((100cqw - ${(across - 1) * gap}px) / ${across * narrowest}))${notes ? ' auto' : ''}`);
  }
  return (
    <div className="flex flex-col gap-6 md:h-full">
      <div className="flex shrink-0 flex-col gap-4">
        {trait && <h2 className={`${TEXT} font-content`}>{trait}</h2>}
        <SearchHead s={s} />
      </div>
      <div className="min-h-0 flex-1 [container-type:inline-size]">
        <div
          className={`grid md:h-full md:grid-cols-[repeat(var(--across),minmax(0,1fr))] md:grid-rows-[var(--rows)] ${notes ? 'gap-y-8 md:gap-x-6 md:gap-y-0' : 'grid-cols-3 gap-3'}`}
          style={{ '--across': across, '--rows': rows.join(' ') } as React.CSSProperties}
        >
          {results.map((r) => (
            <figure key={r.key} className={notes ? 'md:row-span-2 md:grid md:grid-rows-subgrid' : 'min-h-0'}>
              <div className="fit" style={{ '--a': r.image.aspect } as React.CSSProperties}>
                <Picture r={r} w={w} className={r.image.aspect < 0.8 ? 'w-full max-w-[220px] md:max-w-none' : 'w-full'} />
              </div>
              {notes && (
                <div className="md:pb-6">
                  <Caption r={r} />
                </div>
              )}
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Off the stack: slid away to the left, or turned over from its left edge. The one beneath is already there. */
const motions = (turn: PaperSettings['turn'], seconds: number) => {
  const away = turn === 'over' ? { rotateY: -105, x: '-12%', opacity: 0 } : { x: '-100vw', rotate: -3, opacity: 1 };
  const flat = { rotateY: 0, x: '0%', rotate: 0, opacity: 1 };
  const move = { duration: seconds, ease: [0.45, 0.05, 0.25, 1] as [number, number, number, number], opacity: { duration: seconds * 0.35, delay: turn === 'over' ? seconds * 0.55 : 0 } };
  return {
    from: (dir: number) => (dir > 0 ? { ...flat, zIndex: 1 } : { ...away, zIndex: 3 }),
    here: (dir: number) => ({ ...flat, zIndex: dir > 0 ? 1 : 3, transition: { ...move, opacity: { duration: seconds * 0.35 }, zIndex: { duration: 0 } } }),
    // Going back, the old page waits underneath until the returning one has covered it.
    gone: (dir: number) => (dir > 0 ? { ...away, zIndex: 3, transition: { ...move, zIndex: { duration: 0 } } } : { opacity: 0, zIndex: 1, transition: { zIndex: { duration: 0 }, opacity: { delay: seconds, duration: 0.01 } } }),
  };
};

/** The research as a stack of sheets to flip through: arrow keys, the buttons under it, or a swipe. */
export default function Pages({ research, paper, base, access, paused, children }: { research: SharedResearch; paper: PaperSettings; base: Omit<Paper, 'goTo'>; access: React.ReactNode; paused: boolean; children?: React.ReactNode }) {
  const pages = useMemo(() => pagesOf(research, paper), [research, paper]);
  const total = pages.length + 1;
  const [[at, dir], setAt] = useState<[number, number]>([0, 1]);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const page = Math.min(at, total - 1);

  const to = (n: number) => setAt(([now]) => (n < 0 || n >= total || n === now ? [now, 1] : [n, n > now ? 1 : -1]));
  const toRef = useRef(to);
  toRef.current = to;
  const pageRef = useRef(page);
  pageRef.current = page;

  useEffect(() => {
    if (paused) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]')) return;
      const n = { ArrowRight: pageRef.current + 1, PageDown: pageRef.current + 1, ArrowLeft: pageRef.current - 1, PageUp: pageRef.current - 1, Home: 0, End: total - 1 }[e.key];
      if (n === undefined) return;
      e.preventDefault();
      toRef.current(n);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paused, total]);

  // The next page's pictures are there by the time it's turned to.
  useEffect(() => {
    for (const [r, w] of pages[page + 1]?.pictures ?? []) new Image().src = base.src(r.image, w);
  }, [pages, page, base]);

  const context = useMemo<Paper>(() => ({ ...base, goTo: (search) => toRef.current(pages.findIndex((p) => p.search === search)) }), [base, pages]);
  const variants = motions(paper.turn, paper.turnMs / 1000);
  const left = total - 1 - page;
  const last = page === total - 1;
  const nav = 'h-9 w-9 rounded-full text-ink transition-colors duration-150 ease-out hover:bg-black/[0.06] disabled:opacity-25 disabled:hover:bg-transparent';

  return (
    <PaperContext.Provider value={context}>
      <div className="flex h-dvh flex-col overflow-hidden">
        <div className="flex min-h-3 shrink-0 items-center justify-center md:h-[var(--margin)]">{children}</div>
        <div
          className="relative mx-auto min-h-0 animate-sheet-in w-[calc(100%-1.5rem)] flex-1 md:w-[calc(100%-2*var(--margin))]"
          style={{ maxWidth: paper.width, perspective: 2400 }}
          onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
          onTouchEnd={(e) => {
            const from = touch.current;
            touch.current = null;
            if (!from || paused) return;
            const dx = e.changedTouches[0].clientX - from.x;
            if (Math.abs(dx) > 56 && Math.abs(dx) > 2 * Math.abs(e.changedTouches[0].clientY - from.y)) to(page + (dx < 0 ? 1 : -1));
          }}
        >
          {/* What's left of the stack. */}
          {[2, 1].map((n) =>
            left >= n ? (
              <Sheet key={n} paper={{ ...paper, grain: 0, fibres: 0 }} className="!absolute inset-0" style={{ translate: `${n * 2}px ${n * 4}px`, rotate: `${n * 0.12}deg` }}>
                {null}
              </Sheet>
            ) : null,
          )}
          <AnimatePresence initial={false} custom={dir}>
            <motion.div
              key={page}
              custom={dir}
              variants={variants}
              initial="from"
              animate="here"
              exit="gone"
              className="absolute inset-0 origin-left"
              role="group"
              aria-label={`Page ${page + 1} of ${total}`}
            >
              <Sheet paper={paper} className="h-full">
                {last ? (
                  <Colophon access={access} count={`${total}/${total}`} className="h-full overflow-y-auto" />
                ) : (
                  <div className="flex h-full flex-col overflow-y-auto p-5 md:px-[var(--pad)] md:pb-6 md:pt-[var(--pad)]">
                    {/* Pictures take the room there is; words take what they need, and the page scrolls if that's more. */}
                    <div className={`shrink-0 grow md:basis-0 ${pages[page].search ? 'md:h-0 md:min-h-[540px]' : 'md:min-h-fit'}`}>{pages[page].node}</div>
                    <div className="mt-5 flex shrink-0 items-baseline justify-between gap-6 text-muted">
                      <span className="truncate">{page > 0 && research.title}</span>
                      <span className="tabular-nums">
                        {page + 1}/{total}
                      </span>
                    </div>
                  </div>
                )}
              </Sheet>
            </motion.div>
          </AnimatePresence>
        </div>
        <nav aria-label="Pages" className="flex h-14 shrink-0 items-center justify-center gap-3 md:h-[max(3.5rem,var(--margin))]">
          <button type="button" className={nav} disabled={page === 0} onClick={() => to(page - 1)} aria-label="Previous page">
            ←
          </button>
          {/* The number is printed on the page itself. */}
          <span aria-live="polite" className="sr-only">
            Page {page + 1} of {total}
          </span>
          <button type="button" className={nav} disabled={last} onClick={() => to(page + 1)} aria-label="Next page">
            →
          </button>
        </nav>
      </div>
    </PaperContext.Provider>
  );
}
