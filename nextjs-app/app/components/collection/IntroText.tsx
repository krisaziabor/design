'use client';

import React, { useEffect, useMemo } from 'react';
import type { Intro } from '@/app/lib/collection-page';
import type { LibraryItem } from '@/app/lib/library-types';
import { footnotes, spokenTitle } from '@/app/lib/collection-page';
import { usePeek } from './ItemPeek';

/** The introduction's type, for reading and for writing alike. */
export const INTRO = 'max-w-[560px] whitespace-pre-wrap break-words leading-[1.55] text-ink [&>p+p]:mt-[0.8em]';

/** The introduction as a visitor reads it. Words that lead to an item carry its number, show its picture, and open it. */
export default function IntroText({ intro, byId, lit, onOpen, onPeek }: { intro: Intro; /** Items being pointed at elsewhere on the page: their words are marked. */ lit: string[]; byId: Map<string, LibraryItem>; onOpen: (id: string) => void; /** The item being pointed at, so its tile can answer. */ onPeek?: (id: string | null) => void }) {
  const notes = useMemo(() => footnotes(intro), [intro]);
  const { peeking, show, hide, close, card } = usePeek(byId, notes, onOpen);
  useEffect(() => onPeek?.(peeking), [peeking, onPeek]);

  // Ready before they're pointed at.
  const linked = intro.flat().map((s) => s.item).filter(Boolean).join(' ');
  useEffect(() => {
    if (!linked) return;
    const t = window.setTimeout(() => {
      for (const id of linked.split(' ')) {
        const src = byId.get(id)?.thumb;
        if (src) new Image().src = src;
      }
    }, 1200);
    return () => window.clearTimeout(t);
  }, [linked, byId]);

  if (!intro.length) return null;
  return (
    <div className={INTRO}>
      {intro.map((p, i) => (
        <p key={i}>
          {p.map((s, j) => {
            const item = s.item ? byId.get(s.item) : undefined;
            if (!item) return <React.Fragment key={j}>{s.text}</React.Fragment>;
            return (
              <span
                key={j}
                role="button"
                tabIndex={0}
                aria-label={`${s.text}: open ${spokenTitle(item.title) ?? 'the design'}`}
                data-note={notes.get(item.id)}
                data-lit={peeking === item.id || lit.includes(item.id) || undefined}
                className="footnote"
                onPointerEnter={(e) => show(e.currentTarget, item.id, e.clientY)}
                onPointerLeave={hide}
                onFocus={(e) => e.currentTarget.matches(':focus-visible') && show(e.currentTarget, item.id)}
                onBlur={hide}
                onClick={() => {
                  close();
                  onOpen(item.id);
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  e.stopPropagation();
                  close();
                  onOpen(item.id);
                }}
              >
                {s.text}
              </span>
            );
          })}
        </p>
      ))}
      {card}
    </div>
  );
}
