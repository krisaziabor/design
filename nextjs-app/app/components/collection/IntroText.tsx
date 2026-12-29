'use client';

import React, { useEffect } from 'react';
import type { Intro } from '@/app/lib/collection-page';
import type { LibraryItem } from '@/app/lib/library-types';
import { spokenTitle } from '@/app/lib/collection-page';
import { usePeek } from './ItemPeek';

/** The introduction's type, for reading and for writing alike. */
export const INTRO = 'max-w-[560px] whitespace-pre-wrap break-words font-content leading-[1.55] text-ink [&>p+p]:mt-[0.8em]';
export const INTRO_LINK =
  'cursor-pointer underline decoration-black/25 decoration-1 underline-offset-[3px] transition-colors duration-150 ease-out hover:decoration-ink';

/** The introduction as a visitor reads it. Words that lead to an item show its picture, and open it. */
export default function IntroText({ intro, byId, onOpen, onPeek }: { intro: Intro; byId: Map<string, LibraryItem>; onOpen: (id: string) => void; /** The item being pointed at, so its tile can answer. */ onPeek?: (id: string | null) => void }) {
  const { peeking, show, hide, close, card } = usePeek(byId, onOpen);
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
                className={`${INTRO_LINK} rounded-[2px] outline-none focus-visible:bg-black/[0.06]`}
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
