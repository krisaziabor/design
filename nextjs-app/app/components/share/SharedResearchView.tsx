'use client';

import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { MotionConfig } from 'motion/react';
import { PAPER, type PaperSettings } from '@/app/lib/paper';
import type { SharedImage, SharedResearch } from '@/app/lib/share-types';
import Enlarged from './paper/Enlarged';
import Pages from './paper/Pages';
import { Colophon, Findings, Found, Method, Opening, PaperContext, plural, Row, type Paper } from './paper/parts';
import Sheet from './paper/Sheet';

/** DialKit is a design tool: on localhost only, never in the deployed app. */
const DEV = process.env.NODE_ENV === 'development';
const PaperDials = dynamic(() => import('./paper/PaperDials'), { ssr: false });

/**
 * A research page as a visitor sees it: a printed brief on a desk, read and not worked in.
 * Everything it draws comes from `research`, so its look can change here without touching
 * what a link may show. `preview` is the owner looking first, with a switch for the layout.
 */
export default function SharedResearchView({ research, media, access, preview = false }: { research: SharedResearch; media: string; access: React.ReactNode; preview?: boolean }) {
  const [paper, setPaper] = useState<PaperSettings>(PAPER);
  const [open, setOpen] = useState<string | null>(null);
  const all = useMemo(() => research.sections.flatMap((x) => x.searches.flatMap((s) => s.results)), [research]);
  const base = useMemo(() => ({ src: (image: SharedImage, w: number) => `${media}/${image.file}?w=${w}&fit=max&auto=format&q=90`, open: setOpen }), [media]);
  const bar = preview ? <PreviewBar layout={paper.layout} onLayout={(layout) => setPaper((p) => ({ ...p, layout }))} /> : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh bg-[rgb(var(--desk))] text-[14px] leading-[1.4] text-ink" style={{ '--margin': `${paper.margin}px` } as React.CSSProperties}>
        {paper.layout === 'pages' ? (
          <Pages research={research} paper={paper} base={base} access={access} paused={open !== null}>
            {bar}
          </Pages>
        ) : (
          <LongSheet research={research} paper={paper} base={base} access={access}>
            {bar}
          </LongSheet>
        )}
      </div>
      <Enlarged results={all} openKey={open} onOpen={setOpen} src={base.src} />
      {DEV && <PaperDials key={paper.layout} paper={paper} onChange={setPaper} />}
    </MotionConfig>
  );
}

const anchor = (search: string) => `search-${search}`;

function LongSheet({ research, paper, base, access, children }: { research: SharedResearch; paper: PaperSettings; base: Omit<Paper, 'goTo'>; access: React.ReactNode; children?: React.ReactNode }) {
  const context = useMemo<Paper>(
    () => ({
      ...base,
      goTo: (search) => document.getElementById(anchor(search))?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }),
    }),
    [base],
  );
  return (
    <PaperContext.Provider value={context}>
      <div className="flex min-h-3 items-center justify-center md:min-h-[var(--margin)]">{children}</div>
      <div className="mx-auto w-[calc(100%-1.5rem)] pb-3 md:w-[calc(100%-2*var(--margin))] md:pb-[var(--margin)]" style={{ maxWidth: paper.width }}>
        {/* `clip` rather than `hidden`, so the margin labels can stay in view down a long search. */}
        <Sheet paper={paper} className="animate-sheet-in !overflow-clip">
          <article className="flex flex-col gap-16 px-5 pb-24 pt-5 md:gap-24 md:px-7 md:pb-40 md:pt-7">
            <Row label="The brief" sub={research.made}>
              <Opening research={research} />
            </Row>
            <Row label="How it was looked for">
              <Method research={research} />
            </Row>
            {research.summary && (
              <Row label="What turned up" sub={plural(research.count, 'reference')}>
                <Found summary={research.summary} />
              </Row>
            )}
            {research.sections.map((x) => (
              <section key={x.key} className="flex flex-col gap-10 md:gap-14">
                {x.trait && (
                  <Row className="border-t border-hairline pt-5">
                    <h2 className="max-w-[640px] font-content text-[26px] leading-[1.12] tracking-[-0.015em] md:text-[34px]">{x.trait}</h2>
                  </Row>
                )}
                {x.searches.map((s) => (
                  <div key={s.key} id={anchor(s.key)} className="scroll-mt-6">
                    <Row label={s.query} sub={`${s.where}${s.leap ? ' · Leap' : ''}`} sticky className={x.trait ? '' : 'border-t border-hairline pt-5'}>
                      {x.trait ? (
                        s.why && <p className="mb-5 max-w-[560px] text-[15px]">{s.why}</p>
                      ) : (
                        <h2 className="mb-8 max-w-[640px] font-content text-[24px] leading-[1.15] tracking-[-0.01em] md:text-[30px]">{s.why ?? s.query}</h2>
                      )}
                      <Findings s={s} />
                    </Row>
                  </div>
                ))}
              </section>
            ))}
          </article>
          <Colophon access={access} />
        </Sheet>
      </div>
    </PaperContext.Provider>
  );
}

function PreviewBar({ layout, onLayout }: { layout: PaperSettings['layout']; onLayout: (l: PaperSettings['layout']) => void }) {
  return (
    <div className="flex items-center gap-1 py-2 text-[13px]">
      <span className="mr-2 text-muted">Preview</span>
      {(['scroll', 'pages'] as const).map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={layout === l}
          onClick={() => onLayout(l)}
          className={`h-7 rounded-box px-2 transition-colors duration-150 ease-out ${layout === l ? 'bg-black/[0.07] text-ink' : 'text-muted hover:text-ink'}`}
        >
          {l === 'scroll' ? 'Scroll' : 'Pages'}
        </button>
      ))}
    </div>
  );
}
