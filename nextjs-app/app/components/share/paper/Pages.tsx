'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { PaperSettings } from '@/app/lib/paper';
import type { SharedResearch, SharedResult, SharedSearch } from '@/app/lib/share-types';
import { Caption, Colophon, Found, isTall, LeadNote, Method, Opening, PaperContext, Picture, Row, type Paper } from './parts';
import Sheet from './Sheet';

/** How many pictures sit beside the lead, and how many fill a page after it. */
const BESIDE = 4;
const FULL = { wide: 6, tall: 10 };
const [LEAD_W, BESIDE_W, MORE_W] = [1400, 600, 800];

/** `pictures` are what it shows and how wide, so they can be fetched before it's turned to. */
type Page = { key: string; search?: string; pictures?: [SharedResult, number][]; node: React.ReactNode };

function pagesOf(research: SharedResearch): Page[] {
  const pages: Page[] = [
    {
      key: 'opening',
      node: (
        <Row label="The brief" sub={research.made}>
          <Opening research={research} />
        </Row>
      ),
    },
    {
      key: 'method',
      node: (
        <div className="flex flex-col gap-12">
          <Row label="How it was looked for">
            <Method research={research} />
          </Row>
          {research.summary && (
            <Row label="What turned up">
              <Found summary={research.summary} />
            </Row>
          )}
        </div>
      ),
    },
  ];
  for (const x of research.sections) {
    for (const s of x.searches) {
      const [lead, ...others] = s.results;
      const full = isTall(s) ? FULL.tall : FULL.wide;
      // One or two left over go beside the lead too, rather than on a page of their own.
      const near = !isTall(s) && others.length <= BESIDE + 2 ? others.length : BESIDE;
      const beside = others.slice(0, near);
      pages.push({ key: s.key, search: s.key, pictures: [[lead, LEAD_W], ...beside.map((r): [SharedResult, number] => [r, BESIDE_W])], node: <LeadPage trait={x.trait} s={s} lead={lead} beside={beside} /> });
      for (let i = near; i < others.length; i += full) {
        const results = others.slice(i, i + full);
        pages.push({ key: `${s.key}-${i}`, search: s.key, pictures: results.map((r) => [r, MORE_W]), node: <MorePage s={s} results={results} /> });
      }
    }
  }
  return pages;
}

const fit = (r: SharedResult, under: string) => ({ '--a': r.image.aspect, '--under': under }) as React.CSSProperties;

/** The first page of a search: what it was after, its best find, and the next few. */
function LeadPage({ trait, s, lead, beside }: { trait: string | null; s: SharedSearch; lead: SharedResult; beside: SharedResult[] }) {
  return (
    <Row label={s.query} sub={`${s.where}${s.leap ? ' · Leap' : ''}`} className="md:h-full">
      <div className="flex flex-col gap-6 md:h-full">
        <div>
          <h2 className="max-w-[640px] font-content text-[24px] leading-[1.15] tracking-[-0.01em] md:text-[30px]">{trait ?? s.why ?? s.query}</h2>
          {trait && s.why && <p className="mt-1.5 max-w-[560px] text-muted">{s.why}</p>}
        </div>
        <div className={`grid min-h-0 flex-1 gap-8 ${lead.image.aspect < 0.8 ? 'md:grid-cols-[minmax(0,0.6fr)_minmax(0,1fr)]' : 'md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]'}`}>
          <figure className="fit" style={fit(lead, '0px')}>
            <div>
              <Picture r={lead} w={LEAD_W} />
            </div>
          </figure>
          <div className="flex min-h-0 flex-col gap-6">
            <LeadNote r={lead} />
            {beside.length > 0 && (
              <div className={`grid min-h-0 flex-1 gap-3 ${isTall(s) ? 'grid-cols-4' : beside.length > BESIDE ? 'grid-cols-2 md:max-h-[440px] md:grid-rows-3' : 'grid-cols-2 md:max-h-[300px] md:grid-rows-2'}`}>
                {beside.map((r) => (
                  <figure key={r.key} className="fit" style={fit(r, '20px')}>
                    <div>
                      <Picture r={r} w={BESIDE_W} />
                      {r.title && <figcaption className="mt-1 truncate text-[12px] text-muted">{r.title}</figcaption>}
                    </div>
                  </figure>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Row>
  );
}

function MorePage({ s, results }: { s: SharedSearch; results: SharedResult[] }) {
  return (
    <Row label={s.query} sub="Continued" className="md:h-full">
      <div className={`grid gap-x-4 gap-y-5 md:h-full ${isTall(s) ? 'grid-cols-2 md:grid-cols-5 md:grid-rows-2' : 'grid-cols-1 sm:grid-cols-2 md:max-h-[520px] md:grid-cols-3 md:grid-rows-2'}`}>
        {results.map((r) => (
          <figure key={r.key} className="fit" style={fit(r, '58px')}>
            <div>
              <Picture r={r} w={MORE_W} />
              <Caption r={r} lines="line-clamp-2" />
            </div>
          </figure>
        ))}
      </div>
    </Row>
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
  const pages = useMemo(() => pagesOf(research), [research]);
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
                  <div className="flex h-full flex-col overflow-y-auto px-5 pb-6 pt-5 md:px-7">
                    {/* Pictures take the room there is; words take what they need, and the page scrolls if that's more. */}
                    <div className="shrink-0 grow md:min-h-fit md:shrink md:basis-0">
                      <div className="md:h-full md:min-h-[460px]">{pages[page].node}</div>
                    </div>
                    <div className="mt-5 flex shrink-0 items-baseline justify-between gap-6 text-[12px] text-muted">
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
