'use client';

import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import Menu from '@/app/components/shell/Menu';
import { isLight } from '@/app/lib/color';
import type { LibraryItem } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { clock, noteWhen, type Note } from '@/app/lib/notes';
import type { Annotate } from './Annotations';

/**
 * An item's notes, newest first, each numbered to match its marker on the media. The owner's
 * view and a shared collection both use it, so a clip loops and an area lights up the same in each.
 */
export default function NoteList({
  a,
  color,
  actions,
}: {
  a: Annotate;
  /** What clicking a color does. */
  color: { title: (hex: string) => string; onClick: (hex: string) => void };
  /** The ··· menu, for the owner. */
  actions?: (n: Note) => React.ComponentProps<typeof Menu>['items'];
}) {
  const { notes, item } = a;
  const numberOf = useMemo(() => {
    const m = new Map<string, number>();
    [...(notes ?? [])].reverse().forEach((n, i) => m.set(n.key, i + 1));
    return m;
  }, [notes]);
  const isLooping = (n: Note) => Boolean(a.loop && n.end != null && a.loop.start === n.time && a.loop.end === n.end);

  return (
    <AnimatePresence initial={false}>
      {(notes ?? []).map((n) => (
        <motion.div
          key={n.key}
          id={`note-${n.key}`}
          layout="position"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          onMouseEnter={() => n.region && a.setFocusKey(n.key)}
          onMouseLeave={() => a.setFocusKey(null)}
          className={`-mx-2 flex gap-3 rounded-[8px] px-2 py-2 transition-colors duration-150 ease-out ${a.focusKey === n.key ? 'bg-black/[0.03]' : ''}`}
        >
          {n.region && (
            <button
              type="button"
              onClick={() => {
                a.setFocusKey(a.focusKey === n.key ? null : n.key);
                a.playNote(n);
              }}
              className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[6px] bg-well shadow-[0_0_0_1px_rgba(0,0,0,0.06)]"
              aria-label={`Show note ${numberOf.get(n.key)} on the ${item.video ? 'video' : 'image'}`}
            >
              <RegionThumb note={n} item={item} />
            </button>
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {n.end != null && (
              <button
                type="button"
                onClick={() => a.playNote(n)}
                aria-pressed={isLooping(n)}
                title={isLooping(n) ? 'Stop looping' : 'Play this clip on a loop'}
                className={`inline-flex h-6 w-fit items-center gap-1.5 rounded-full pl-1.5 pr-2 tabular-nums transition-colors duration-150 ease-out ${
                  isLooping(n) ? 'bg-ink text-off-white' : 'bg-well text-ink/80 hover:bg-black/[0.07]'
                }`}
              >
                {isLooping(n) ? <LoopIcon /> : <PlayIcon />}
                {noteWhen(n)}
              </button>
            )}
            {n.text && <p className="whitespace-pre-wrap font-content">{n.text}</p>}
            {n.colors.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {n.colors.map((hex) => (
                  <Swatch key={hex} hex={hex} onClick={() => color.onClick(hex)} title={color.title(hex)} />
                ))}
              </div>
            )}
            <div className="flex items-center gap-2 text-muted">
              {n.region && <span className="tabular-nums text-black/30">{numberOf.get(n.key)}</span>}
              <span>{formatShort(n.at)}</span>
              {n.time != null && n.end == null && (
                <button type="button" onClick={() => a.playNote(n)} className="tabular-nums transition-colors duration-150 ease-out hover:text-ink" title="Go to this frame">
                  {clock(n.time)}
                </button>
              )}
              <span className="flex-1" />
              {actions && (
                <Menu
                  label="Note actions"
                  triggerClassName="-my-1 flex h-7 w-7 items-center justify-center rounded-box text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink"
                  trigger={
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
                      <circle cx="3" cy="7" r="1.1" />
                      <circle cx="7" cy="7" r="1.1" />
                      <circle cx="11" cy="7" r="1.1" />
                    </svg>
                  }
                  items={actions(n)}
                />
              )}
            </div>
          </div>
        </motion.div>
      ))}
    </AnimatePresence>
  );
}

/** The saved snapshot of a note's area, or (for older notes without one) a live crop of the still. */
function RegionThumb({ note, item }: { note: Note; item: LibraryItem }) {
  if (note.snapshot) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`${note.snapshot}?w=224&auto=format`} alt="" className="h-full w-full object-cover" />;
  }
  const r = note.region!;
  const src = item.image ? `${item.image}?w=800&auto=format` : item.thumb;
  if (!src) return null;
  // Scale the whole image so the area fills the square, then shift it into view.
  const s = 1 / Math.max(r.w, r.h);
  return (
    <span
      className="absolute inset-0 bg-no-repeat"
      style={{
        backgroundImage: `url(${src})`,
        backgroundSize: `${s * 100}% auto`,
        backgroundPosition: `${(r.x / Math.max(1e-6, 1 - r.w)) * 100}% ${(r.y / Math.max(1e-6, 1 - r.h)) * 100}%`,
      }}
    />
  );
}

export function Swatch({ hex, onClick, onRemove, title }: { hex: string; onClick?: () => void; onRemove?: () => void; title?: string }) {
  const light = isLight(hex);
  return (
    <span className="group/sw relative inline-flex">
      <button
        type="button"
        onClick={onClick}
        title={title ?? hex}
        className="flex h-6 items-center gap-1.5 rounded-full border border-black/[0.08] bg-surface/60 py-0.5 pl-0.5 pr-2 tabular-nums text-muted transition-colors duration-150 ease-out hover:border-black/[0.16] hover:text-ink"
      >
        <span className={`h-[18px] w-[18px] rounded-full ${light ? 'shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)]' : ''}`} style={{ background: hex }} />
        <span className="text-[12px]">{hex}</span>
      </button>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${hex}`}
          className="-ml-1 flex h-6 w-5 items-center justify-center text-muted transition-colors duration-150 ease-out hover:text-ink"
        >
          ×
        </button>
      )}
    </span>
  );
}

function PlayIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden>
      <path d="M2.5 1.6v6.8a.4.4 0 0 0 .6.35l5.6-3.4a.4.4 0 0 0 0-.7L3.1 1.25a.4.4 0 0 0-.6.35Z" />
    </svg>
  );
}

function LoopIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 5.5V5a2 2 0 0 1 2-2h6M8.5 1.5 10 3 8.5 4.5M10 6.5V7a2 2 0 0 1-2 2H2M3.5 10.5 2 9l1.5-1.5" />
    </svg>
  );
}

function formatShort(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
