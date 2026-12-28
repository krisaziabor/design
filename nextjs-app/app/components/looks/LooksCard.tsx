'use client';

import React, { useEffect } from 'react';
import { countLooks, describeAll, stopLooks, useLooks } from './runner';
import { LOOK_COST } from '@/app/lib/look-types';

/** Fewer than this get described on their own as they come in, so there's nothing to ask. */
const WORTH_ASKING = 15;

const dollars = (n: number) => {
  const d = n * LOOK_COST;
  return d < 1 ? 'under $1' : `about $${Math.round(d)}`;
};

/** In Review: how much of the library search can't see yet, and a way to fix that. */
export default function LooksCard() {
  const { left, running, done, total, missed, error } = useLooks();
  useEffect(() => void countLooks(), []);
  // A quiet run over a few new items stays quiet.
  const loud = running && total > WORTH_ASKING;
  if (!loud && !error && (left ?? 0) < WORTH_ASKING) return null;

  return (
    <section aria-label="Descriptions" className="mb-10 max-w-[720px]">
      <h2 className="font-content italic text-muted">Search can’t see these yet</h2>
      <div className="mt-1 flex items-start gap-4 border-b border-hairline py-3">
        <div className="min-w-0 flex-1">
          {loud ? (
            <>
              <p className="tabular-nums" role="status">
                Describing {done + missed} of {total}
              </p>
              <div className="mt-2 h-[3px] max-w-[320px] overflow-hidden rounded-full bg-black/[0.06]">
                <div className="h-full origin-left rounded-full bg-ink transition-transform duration-300 ease-out" style={{ transform: `scaleX(${total ? (done + missed) / total : 0})` }} />
              </div>
              <p className="mt-2 text-muted">It carries on while this tab stays open, on any page. Stopping keeps what’s done.</p>
            </>
          ) : (
            <>
              <p className="tabular-nums">{left} pictures have no description</p>
              <p className="mt-0.5 text-muted">
                Claude can write a line or two on how each one looks, so searching finds them by it. It’s a one-time job, {dollars(left ?? 0)} of Claude use, and new items are done as they’re added.
              </p>
              {error && <p className="mt-1 text-ink">{error}.</p>}
              {!error && missed > 0 && done > 0 && <p className="mt-1 text-muted">{missed} couldn’t be read last time.</p>}
            </>
          )}
        </div>
        {loud ? (
          <button type="button" onClick={stopLooks} className="h-7 shrink-0 rounded-box px-2 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink">
            Stop
          </button>
        ) : (
          <button type="button" onClick={() => void describeAll()} className="h-7 shrink-0 rounded-box bg-ink px-2.5 text-off-white">
            {error || missed ? 'Try again' : 'Describe them'}
          </button>
        )}
      </div>
    </section>
  );
}
