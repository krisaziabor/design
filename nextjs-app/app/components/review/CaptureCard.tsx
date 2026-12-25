'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Ellipsis, NoteField } from '@/app/components/library/AddTray';
import FilingEditor from '@/app/components/library/FilingEditor';
import { CAPTURE_LABEL, isFiled, type Capture, type CaptureEdit } from '@/app/lib/capture-types';
import { creatorLabel } from '@/app/lib/creator';
import type { LibraryCollection, LibraryTypeDef } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

/** "just now", "12 min ago", "3 h ago", then the date. */
function ago(iso: string) {
  const min = Math.floor((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const MISSED = {
  picture: 'The original picture couldn’t be copied, so this is how it looked on screen.',
  video: 'The video couldn’t be copied, so this is a still that links to the page.',
} as const;

/** One thing waiting: its picture on the left, everything you can change on the right. */
export default function CaptureCard({
  capture: c,
  types,
  collections,
  selected,
  adding,
  onEdit,
  onCollectionCreated,
  onAdd,
  onRemove,
}: {
  capture: Capture;
  types: LibraryTypeDef[];
  collections: LibraryCollection[];
  selected: boolean;
  adding: boolean;
  onEdit: (change: CaptureEdit) => void;
  onCollectionCreated: (c: LibraryCollection) => void;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const filed = isFiled(c);
  const label = adding ? 'Adding' : c.working ? 'Filing' : !filed ? 'Choose a Type' : null;
  const missed = c.missed && (c.kind === 'picture' || c.kind === 'video') ? MISSED[c.kind] : null;
  const sized = (w: number) => (c.image && !/\.(svg|gif)$/.test(c.image) && c.width && c.width > w ? `${c.image}?w=${w}&auto=format&q=90` : c.image);

  return (
    <article
      className="grid gap-x-8 gap-y-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
      aria-label={c.title}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          onAdd();
        }
      }}
    >
      <div
        className={`relative self-start overflow-hidden rounded-box border transition-[border-color,box-shadow] duration-150 ease-out ${
          selected ? 'border-transparent shadow-[0_0_0_1px_rgb(var(--ink)/0.5)]' : 'border-hairline'
        } bg-well`}
      >
        {c.video ? (
          <video src={c.video} poster={sized(880) ?? undefined} controls muted loop playsInline preload="metadata" className="block max-h-[420px] w-full" />
        ) : (
          c.image && (
            <a href={c.image} target="_blank" rel="noreferrer" title="Open at full size" className="block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={sized(880)!}
                alt=""
                width={c.width ?? undefined}
                height={c.height ?? undefined}
                className="mx-auto block h-auto max-h-[420px] w-auto max-w-full"
              />
            </a>
          )
        )}
      </div>

      <div className="flex min-w-0 flex-col">
        <input
          value={c.title}
          onChange={(e) => onEdit({ title: e.target.value })}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' && !(e.metaKey || e.ctrlKey)) || e.key === 'Escape') (e.target as HTMLInputElement).blur();
          }}
          disabled={adding}
          spellCheck={false}
          aria-label="Title"
          className="-mx-1 w-full truncate rounded-[2px] bg-transparent px-1 font-content text-ink focus:bg-off-white-dark/60 focus:outline-none"
        />
        <p className="truncate text-muted">
          {CAPTURE_LABEL[c.kind]} ·{' '}
          <a
            href={c.url}
            target="_blank"
            rel="noreferrer"
            title={c.url}
            className="underline decoration-black/15 underline-offset-[3px] hover:text-ink hover:decoration-black/40"
          >
            {c.host}
          </a>
          {c.creator && <> · {creatorLabel(c.creator)}</>} · <span suppressHydrationWarning>{ago(c.capturedAt)}</span>
        </p>
        {c.saved && <p className="text-muted">You already have something from this link.</p>}
        {missed && <p className="mt-1 leading-snug text-muted">{missed}</p>}

        <motion.div
          className="mt-3"
          initial={false}
          animate={{ opacity: c.working ? 0.45 : 1, filter: c.working ? 'blur(1.5px)' : 'blur(0px)' }}
          transition={{ duration: DURATION.standard, ease: EASE_OUT }}
        >
          <FilingEditor
            idPrefix={c.id}
            value={c.filing}
            onChange={(filing) => onEdit({ filing })}
            types={types}
            collections={collections}
            onCollectionCreated={onCollectionCreated}
            disabled={adding || c.working}
          />
        </motion.div>
        {c.reason && <p className="mt-2 font-content italic leading-snug text-muted">{c.reason}</p>}
        {/* Esc leaves the field, as it does the title, so the card's keys work again. */}
        <div onKeyDown={(e) => e.key === 'Escape' && (e.target as HTMLElement).blur()}>
          <NoteField value={c.note} onChange={(note) => onEdit({ note })} disabled={adding} />
        </div>

        <div className="mt-2.5 flex items-center justify-end gap-1">
          <span className="relative mr-auto h-5 min-w-0 flex-1 overflow-hidden">
            <AnimatePresence mode="popLayout" initial={false}>
              {label && (
                <motion.span
                  key={label}
                  initial={{ opacity: 0, y: 6, filter: 'blur(2px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -4, filter: 'blur(2px)' }}
                  transition={{ duration: DURATION.standard, ease: EASE_OUT }}
                  className="block truncate text-muted"
                >
                  {label}
                  {(adding || c.working) && <Ellipsis />}
                </motion.span>
              )}
            </AnimatePresence>
          </span>
          <button
            type="button"
            onClick={onRemove}
            disabled={adding}
            title="Remove  x"
            className="h-7 rounded-box px-2 text-muted transition-colors duration-150 ease-out hover:text-ink disabled:opacity-40"
          >
            Remove
          </button>
          <button
            type="button"
            onClick={onAdd}
            disabled={adding || c.working || !filed}
            title={c.working ? 'Still filing' : filed ? 'Add to library  ↵' : 'Choose a Type first'}
            className="h-7 rounded-box border border-black/[0.08] px-2.5 text-ink transition-[border-color,opacity] duration-150 ease-out hover:border-black/[0.16] disabled:opacity-40"
          >
            Add
          </button>
        </div>
      </div>
    </article>
  );
}
