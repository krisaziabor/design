'use client';

import React, { createContext, useContext, useRef } from 'react';
import { useInView } from 'motion/react';
import { Signature } from '@/app/components/shell/Signature';
import { RESEARCH_SOURCES, SOURCE_LABELS } from '@/app/lib/mobbin-types';
import type { PaperSettings } from '@/app/lib/paper';
import type { SharedImage, SharedResearch, SharedResult, SharedSearch } from '@/app/lib/share-types';

/** What the printed parts need from the page they're on. */
export type Paper = {
  src: (image: SharedImage, w: number) => string;
  /** Enlarges a picture. */
  open: (key: string) => void;
  /** Goes to a search's findings: down the sheet, or to its page. */
  goTo: (search: string) => void;
};
export const PaperContext = createContext<Paper | null>(null);
const usePaper = () => useContext(PaperContext)!;

/** The sheet's words. One size throughout: ink against muted, and the serif for what Claude wrote. */
export const TEXT = 'max-w-[560px]';
const link = 'underline decoration-black/20 underline-offset-[3px] transition-colors duration-150 ease-out hover:decoration-ink';
export const isTall = (s: SharedSearch) => s.results.filter((r) => r.image.aspect < 0.8).length > s.results.length / 2;
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const nameOf = (r: SharedResult) => r.title ?? 'this picture';

/** How many of a search's pictures get their notes, and how many go across. The rest are small, without words. */
export const noted = (s: SharedSearch, paper: PaperSettings) => {
  const across = isTall(s) ? paper.phones : paper.screens;
  return { across, count: across * (isTall(s) ? 1 : 2) };
};

/** A quiet label with what it's about under it. */
export function Part({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-muted">{label}</h2>
      {children}
    </section>
  );
}

/** What it's called, and when it was asked. */
export function Title({ research }: { research: SharedResearch }) {
  return (
    <header>
      <h1 className="font-content">{research.title}</h1>
      <p className="tabular-nums text-muted">
        {research.made}, {plural(research.count, 'reference')}
      </p>
    </header>
  );
}

export const hasBrief = ({ brief }: SharedResearch) => Boolean(brief && (brief.text || brief.from.length));

/** The question, as it was written, and the pictures it started from. */
export function Brief({ research }: { research: SharedResearch }) {
  const { src } = usePaper();
  const { brief } = research;
  if (!brief || !hasBrief(research)) return null;
  return (
    <Part label="The brief">
      {brief.text && <blockquote className={`${TEXT} whitespace-pre-line`}>{brief.text}</blockquote>}
      {brief.from.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-4">
          {brief.from.map((f) => (
            <figure key={f.key} style={{ width: f.image.aspect < 0.8 ? 140 : 240 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src(f.image, 600)} alt={f.title} className="w-full bg-well" style={{ aspectRatio: f.image.aspect }} />
              <figcaption className="mt-2 text-muted">Started from {f.title}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </Part>
  );
}

/** How it was looked for: the approach, then where, with the words that were used. */
export function Method({ research }: { research: SharedResearch }) {
  const { goTo } = usePaper();
  const searches = research.sections.flatMap((x) => x.searches);
  const traits = research.sections.filter((x) => x.trait).length;
  const leaps = searches.some((s) => s.leap);
  return (
    <Part label="How it was looked for">
      <p className={TEXT}>
        {traits > 0
          ? `Claude read the brief as ${plural(traits, 'trait')} and looked for each one on its own${leaps ? ': directly, and as a leap, where the same move turns up in another field or century' : ''}. `
          : 'Claude split the brief into separate questions and searched for each one. '}
        Every picture was looked at, and kept only if it fits.
      </p>
      <dl className="mt-2 flex flex-col gap-4">
        {RESEARCH_SOURCES.filter((s) => research.sources.includes(s)).map((source) => (
          <div key={source}>
            <dt className="text-muted">{SOURCE_LABELS[source]}</dt>
            {searches
              .filter((s) => s.source === source)
              .map((s) => (
                <dd key={s.key}>
                  <button type="button" onClick={() => goTo(s.key)} className="text-left">
                    <span className={link}>{s.query}</span>
                    {'\u00a0'}
                    <span className="tabular-nums text-muted">{s.results.length}</span>
                  </button>
                </dd>
              ))}
          </div>
        ))}
      </dl>
    </Part>
  );
}

/** The answer, in short. */
export function Found({ summary }: { summary: string }) {
  return (
    <Part label="What turned up">
      <p className={`${TEXT} whitespace-pre-line font-content leading-[1.55]`}>{summary}</p>
    </Part>
  );
}

/** What a search was after, then the words it used and where. */
export function SearchHead({ s, className = '' }: { s: SharedSearch; className?: string }) {
  return (
    <header className={`${TEXT} ${className}`}>
      <h3>{s.why ?? s.query}</h3>
      <p className="text-muted">
        {s.why && `${s.query}, `}
        {s.where}
        {s.leap && ', a leap'}
      </p>
    </header>
  );
}

/** A picture that opens larger. */
export function Picture({ r, w, className = 'w-full' }: { r: SharedResult; w: number; className?: string }) {
  const { src, open } = usePaper();
  return (
    <button
      type="button"
      onClick={() => open(r.key)}
      aria-label={`Enlarge ${nameOf(r)}`}
      className={`block bg-well shadow-[0_0_0_0.5px_rgba(0,0,0,0.14)] outline-offset-2 transition-opacity duration-150 ease-out hover:opacity-90 ${className}`}
      style={{ aspectRatio: r.image.aspect }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src(r.image, w)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
    </button>
  );
}

/** Whose it is and why it fits, always in full. */
export function Caption({ r }: { r: SharedResult }) {
  if (!r.title && !r.note) return null;
  return (
    <figcaption className="mt-2 shrink-0 font-content">
      {r.title && (
        <p className="break-words">
          {r.title}
          {r.maker && <span className="text-muted">, {r.maker}</span>}
        </p>
      )}
      {r.note && <p className="text-muted">{r.note}</p>}
    </figcaption>
  );
}

/** One search on the long sheet: the best few with their notes, then the rest small. */
export function Findings({ s, paper }: { s: SharedSearch; paper: PaperSettings }) {
  const tall = isTall(s);
  const { across, count } = noted(s, paper);
  const rest = s.results.slice(count);
  const shapes = rest.map((r) => r.image.aspect);
  const alike = Math.max(...shapes) < Math.min(...shapes) * 1.15;
  return (
    <div className="flex flex-col gap-8">
      <div className="grid gap-x-6 gap-y-8 md:grid-cols-[repeat(var(--across),minmax(0,1fr))]" style={{ '--across': across } as React.CSSProperties}>
        {s.results.slice(0, count).map((r) => (
          <figure key={r.key}>
            {/* A phone on its own line doesn't take the whole width. */}
            <div className={r.image.aspect < 0.8 ? 'max-w-[220px] md:max-w-[280px]' : undefined}>
              <Picture r={r} w={1200} />
            </div>
            <Caption r={r} />
          </figure>
        ))}
      </div>
      {rest.length > 0 && (
        // All one shape, they line up in columns. Otherwise they share a height instead.
        <div className={alike ? `grid gap-3 ${tall ? 'grid-cols-4 md:grid-cols-8' : 'grid-cols-2 md:grid-cols-4'}` : 'flex flex-wrap gap-3'}>
          {rest.map((r) => (
            <div key={r.key} style={alike ? undefined : { width: `min(100%, ${Math.round(r.image.aspect * 128)}px)` }}>
              <Picture r={r} w={500} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The foot of the sheet: what this is, how long it's here for, and whose it is. */
export function Colophon({ access, count, className = '' }: { access: React.ReactNode; count?: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.6 });
  return (
    <footer className={`relative flex flex-col gap-8 p-5 md:p-[var(--pad)] ${className}`}>
      <div aria-hidden className="absolute inset-0 -z-20 bg-[rgb(var(--paper-foot))]" />
      <Part label="This page">
        <p className={TEXT}>One piece of design research: the brief, how it was looked into, and what turned up. Pictures belong to their makers, and open larger with a link to where they were found.</p>
      </Part>
      <Part label="Research">
        <p className={TEXT}>A brief goes in as plain sentences. Claude plans the searches, looks at every picture that comes back, keeps what fits and writes down why.</p>
      </Part>
      <Part label="The library">
        <p className={TEXT}>A private design library, kept as a working reference. Research starts from what’s in it and adds to it.</p>
      </Part>
      <div>{access}</div>
      <div className="mt-auto flex items-end justify-between gap-6 pt-4">
        <div ref={ref} className="w-[72px]">
          <Signature write={seen} weight={4} />
        </div>
        {count && <span className="tabular-nums text-muted">{count}</span>}
      </div>
    </footer>
  );
}
