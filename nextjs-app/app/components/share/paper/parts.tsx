'use client';

import React, { createContext, useContext, useRef } from 'react';
import { useInView } from 'motion/react';
import { Signature } from '@/app/components/shell/Signature';
import { RESEARCH_SOURCES, SOURCE_LABELS, sourceList, type ResearchSource } from '@/app/lib/mobbin-types';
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

export const label = 'font-content italic text-muted';
const link = 'underline decoration-black/20 underline-offset-[3px] transition-colors duration-150 ease-out hover:decoration-ink';
export const isTall = (s: SharedSearch) => s.results.filter((r) => r.image.aspect < 0.8).length > s.results.length / 2;
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const nameOf = (r: SharedResult) => r.title ?? 'this picture';

/** A margin label with what it's about beside it: the sheet's one recurring shape. */
export function Row({ label: text, sub, children, sticky, className = '' }: { label?: React.ReactNode; sub?: React.ReactNode; children: React.ReactNode; sticky?: boolean; className?: string }) {
  return (
    <div className={`grid gap-x-8 gap-y-3 md:grid-cols-[minmax(110px,13%)_minmax(0,1fr)] ${className}`}>
      <div>
        {text && (
          <div className={sticky ? 'md:sticky md:top-6' : undefined}>
            <p className={`${label} break-words`}>{text}</p>
            {sub && <p className="text-[12px] text-muted">{sub}</p>}
          </div>
        )}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** The question: the brief as it was written, and the pictures it started from. */
export function Opening({ research }: { research: SharedResearch }) {
  const { src } = usePaper();
  const { brief } = research;
  return (
    <div className={`grid gap-x-10 gap-y-8 ${brief?.from.length ? 'md:grid-cols-[minmax(0,1fr)_32%]' : ''}`}>
      <div className="flex max-w-[640px] flex-col gap-8">
        <h1 className="font-content text-[36px] leading-[1.05] tracking-[-0.02em] md:text-[56px]">{research.title}</h1>
        {brief?.text && (
          <blockquote className="relative whitespace-pre-line text-[19px] leading-[1.32] md:text-[22px] md:leading-[1.28]">
            <span aria-hidden className="absolute right-full top-0 pr-[0.12em]">
              “
            </span>
            {brief.text}
            <span aria-hidden>”</span>
          </blockquote>
        )}
      </div>
      {brief && brief.from.length > 0 && (
        <div className="flex flex-col gap-4">
          {brief.from.map((f) => (
            <figure key={f.key} style={{ maxWidth: f.image.aspect < 0.8 ? 240 : undefined }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src(f.image, 800)} alt={f.title} className="w-full bg-well" style={{ aspectRatio: f.image.aspect }} />
              <figcaption className="mt-1.5 text-[12px] text-muted">Started from {f.title}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}

const TOOLS: Record<ResearchSource, string> = {
  library: 'References saved before',
  mobbin: 'Screens from shipped apps and sites',
  arena: 'Art, print and visual culture',
  museum: 'The Met, the V&A and Cleveland',
};

/** How it was looked for: the approach, where, and the words that were used. */
export function Method({ research }: { research: SharedResearch }) {
  const { goTo } = usePaper();
  const searches = research.sections.flatMap((x) => x.searches);
  const traits = research.sections.filter((x) => x.trait).length;
  const leaps = searches.some((s) => s.leap);
  const where = sourceList(research.sources);
  return (
    <div className="flex max-w-[720px] flex-col gap-6">
      <p className="text-[15px] leading-[1.5]">
        {traits > 0
          ? `Claude read the brief as ${plural(traits, 'trait')} and looked for each one on its own${leaps ? ': directly, and as a leap, where the same move turns up in another field or century' : ''}. `
          : 'Claude split the brief into separate questions and searched for each one. '}
        {plural(searches.length, 'search', 'searches')} across {where} turned up {plural(research.count, 'reference')}, each looked at and kept only if it fits.
      </p>
      <dl className="border-t border-hairline text-[13px]">
        {RESEARCH_SOURCES.filter((s) => research.sources.includes(s)).map((source) => (
          <div key={source} className="grid gap-x-6 gap-y-1 border-b border-hairline py-2.5 sm:grid-cols-[190px_minmax(0,1fr)]">
            <dt>
              {SOURCE_LABELS[source]}
              <span className="block text-[12px] text-muted">{TOOLS[source]}</span>
            </dt>
            <dd className="flex flex-wrap gap-x-4 gap-y-1">
              {searches
                .filter((s) => s.source === source)
                .map((s) => (
                  <button key={s.key} type="button" onClick={() => goTo(s.key)} className="text-left">
                    <span className={link}>{s.query}</span> <span className="tabular-nums text-muted">{s.results.length}</span>
                  </button>
                ))}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** The answer, in short. */
export function Found({ summary }: { summary: string }) {
  return <p className="max-w-[720px] whitespace-pre-line font-content text-[18px] leading-[1.5] md:text-[20px]">{summary}</p>;
}

/** A picture that opens larger. */
export function Picture({ r, w }: { r: SharedResult; w: number }) {
  const { src, open } = usePaper();
  return (
    <button
      type="button"
      onClick={() => open(r.key)}
      aria-label={`Enlarge ${nameOf(r)}`}
      className="block w-full bg-well shadow-[0_0_0_0.5px_rgba(0,0,0,0.14)] outline-offset-2 transition-opacity duration-150 ease-out hover:opacity-90"
      style={{ aspectRatio: r.image.aspect }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src(r.image, w)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
    </button>
  );
}

export function Caption({ r, lines = 'line-clamp-4' }: { r: SharedResult; lines?: string }) {
  if (!r.title && !r.note) return null;
  return (
    <figcaption className="mt-1.5 text-[12px] leading-[1.35]">
      {r.title && (
        <p className="truncate">
          {r.title}
          {r.maker && <span className="text-muted">, {r.maker}</span>}
        </p>
      )}
      {r.note && <p className={`text-muted ${lines}`}>{r.note}</p>}
    </figcaption>
  );
}

/** The first result, given room, with why it leads. */
export function LeadNote({ r }: { r: SharedResult }) {
  return (
    <div className="flex flex-col gap-1.5">
      {r.title && (
        <p className="text-[13px]">
          {r.title}
          {r.maker && <span className="text-muted">, {r.maker}</span>}
        </p>
      )}
      {r.note && <p className="font-content text-[17px] leading-[1.42]">{r.note}</p>}
    </div>
  );
}

/**
 * Pictures in rows of one height, each at its own proportions. They wrap by width, so a row
 * holds two screens or four phones, and fewer on a small screen.
 */
export function Rows({ results, height, gap, children }: { results: SharedResult[]; height: number; gap: string; children: (r: SharedResult) => React.ReactNode }) {
  return (
    <div className={`flex flex-wrap ${gap}`}>
      {results.map((r) => (
        <figure key={r.key} className="min-w-0" style={{ flex: `${r.image.aspect} 1 ${Math.round(r.image.aspect * height)}px`, maxWidth: Math.round(r.image.aspect * height * 1.7) }}>
          {children(r)}
        </figure>
      ))}
      {/* Keeps the last row from stretching to fill the width. */}
      <div aria-hidden className="h-0 grow-[999] basis-0" />
    </div>
  );
}

/** How many follow the lead with their notes: a row of phones, or three rows of wider pictures. */
const PLATES = { tall: 5, wide: 6 };

/** One search on the long sheet: a lead, the next few with their notes, then the rest small. */
export function Findings({ s }: { s: SharedSearch }) {
  const [lead, ...others] = s.results;
  const tall = isTall(s);
  const most = tall ? PLATES.tall : PLATES.wide;
  // One or two over aren't worth a row of their own.
  const cut = others.length <= most + 2 ? others.length : most;
  const plates = others.slice(0, cut);
  const rest = others.slice(cut);
  return (
    <div className="flex flex-col gap-10">
      <figure className="flex flex-col gap-x-8 gap-y-3 md:flex-row md:items-end">
        <div className="shrink-0" style={{ width: `min(100%, ${lead.image.aspect < 0.8 ? 300 : lead.image.aspect < 1.15 ? 440 : 640}px)` }}>
          <Picture r={lead} w={1400} />
        </div>
        <figcaption className="min-w-0 max-w-[320px]">
          <LeadNote r={lead} />
        </figcaption>
      </figure>
      {plates.length > 0 && (
        <Rows results={plates} height={tall ? 340 : 230} gap="gap-x-4 gap-y-7">
          {(r) => (
            <>
              <Picture r={r} w={900} />
              <Caption r={r} />
            </>
          )}
        </Rows>
      )}
      {rest.length > 0 && (
        <div>
          <p className="mb-2 text-[12px] text-muted">{rest.length} more</p>
          <Rows results={rest} height={tall ? 130 : 84} gap="gap-2">
            {(r) => <Picture r={r} w={400} />}
          </Rows>
        </div>
      )}
    </div>
  );
}

/** The foot of the sheet: whose it is, what this is, and how long it's here for. */
export function Colophon({ access, count, className = '' }: { access: React.ReactNode; count?: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.6 });
  return (
    <footer className={`relative flex flex-col justify-between gap-16 px-5 pb-6 pt-6 text-[13px] md:gap-24 md:px-7 ${className}`}>
      <div aria-hidden className="absolute inset-0 -z-20 bg-[rgb(var(--paper-foot))]" />
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-3 md:ml-[calc(13%+2rem)]">
        <About title="This page">One piece of design research: the brief, how it was looked into, and what turned up. Pictures belong to their makers, and open larger with a link to where they were found.</About>
        <About title="Research">A brief goes in as plain sentences. Claude plans the searches, looks at every picture that comes back, keeps what fits and writes down why.</About>
        <About title="The library">A private design library, kept as a working reference. Research starts from what’s in it and adds to it.</About>
      </div>
      <div className="flex flex-col-reverse items-start justify-between gap-10 md:flex-row md:items-end">
        <div ref={ref} className="w-[200px] md:w-[300px]">
          <Signature write={seen} weight={2.6} />
        </div>
        <div className="flex w-full items-end justify-between gap-8 md:w-[42%]">
          <div className="min-w-0 flex-1">{access}</div>
          {count && <span className="shrink-0 tabular-nums text-muted">{count}</span>}
        </div>
      </div>
    </footer>
  );
}

function About({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className={label}>{title}</h2>
      <p className="mt-1 max-w-[300px] leading-[1.45] text-ink/80">{children}</p>
    </div>
  );
}
