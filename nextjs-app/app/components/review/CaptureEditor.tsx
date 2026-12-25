'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Ellipsis, NoteField } from '@/app/components/library/AddTray';
import FilingEditor, { Field } from '@/app/components/library/FilingEditor';
import { CAPTURE_LABEL, isFiled, whyFailed, type Capture, type CaptureEdit } from '@/app/lib/capture-types';
import { creatorLabel } from '@/app/lib/creator';
import type { LibraryCollection, LibraryTypeDef } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

export type EditorProps = {
  capture: Capture;
  types: LibraryTypeDef[];
  collections: LibraryCollection[];
  adding: boolean;
  onEdit: (change: CaptureEdit) => void;
  onCollectionCreated: (c: LibraryCollection) => void;
  onAdd: () => void;
  onRemove: () => void;
  /** Have Claude try filing it again. */
  onRetry: () => void;
};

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
  link: 'This page has no preview image, so it’s saved as a link only.',
} as const;

/** The picture's address at `w` pixels wide, or as it came when that's smaller (or can't be resized). */
export const sizedImage = (c: Capture, w: number) =>
  c.image && !/\.(svg|gif)$/.test(c.image) && c.width && c.width > w ? `${c.image}?w=${w}&auto=format&q=90` : c.image;

const LINK = 'underline decoration-black/15 underline-offset-[3px] transition-colors duration-150 ease-out hover:text-ink hover:decoration-black/40';

/** What it's waiting for, then Remove and Add. */
export function CaptureActions({ capture: c, adding, onAdd, onRemove, idle }: Pick<EditorProps, 'capture' | 'adding' | 'onAdd' | 'onRemove'> & { idle?: string }) {
  const filed = isFiled(c);
  const label = adding ? 'Adding' : c.working ? 'Filing' : !filed ? 'Choose a Type' : idle ?? null;
  return (
    <div className="flex items-center justify-end gap-1">
      <span className="relative mr-auto h-5 min-w-0 flex-1 overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          {label && (
            <motion.span
              key={label === idle ? 'idle' : label}
              initial={{ opacity: 0, y: 6, filter: 'blur(2px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -4, filter: 'blur(2px)' }}
              transition={{ duration: DURATION.standard, ease: EASE_OUT }}
              className="block truncate tabular-nums text-muted"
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
  );
}

/** Everything about one item, all of it editable in place: the same property list an opened item has. */
export function CaptureFields({ capture: c, types, collections, adding, onEdit, onCollectionCreated, onRetry, onClose }: Omit<EditorProps, 'onAdd' | 'onRemove'> & { onClose: () => void }) {
  const missed = c.missed && (c.kind === 'picture' || c.kind === 'video' || c.kind === 'link') ? MISSED[c.kind] : null;
  const file = c.video ?? c.image;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div>
        <div className="flex items-start gap-1">
          <textarea
            value={c.title}
            rows={1}
            onChange={(e) => onEdit({ title: e.target.value.replace(/\n/g, ' ') })}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' && !(e.metaKey || e.ctrlKey)) || e.key === 'Escape') {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            disabled={adding}
            spellCheck={false}
            aria-label="Title"
            className="-ml-1.5 mt-[1px] block min-w-0 flex-1 resize-none rounded-box bg-transparent px-1.5 py-0.5 font-content text-[16px] leading-[1.35] text-ink transition-colors duration-150 ease-out [field-sizing:content] hover:bg-black/[0.035] focus:bg-black/[0.05] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            title="Close  esc"
            aria-label="Close"
            className="-mr-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-box text-muted transition-colors duration-150 ease-out hover:text-ink"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden>
              <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" />
            </svg>
          </button>
        </div>
        {c.saved && <p className="mt-1 leading-snug text-muted">Something from this link is already in the library.</p>}
        {missed && <p className="mt-1 leading-snug text-muted">{missed}</p>}
        {/* Goes once there's a Type, whoever chose it. */}
        {c.failed && !isFiled(c) && (
          <div role="status" className="mt-1 flex gap-2 leading-snug text-muted">
            <span aria-hidden className={`mt-[6px] h-[7px] w-[7px] shrink-0 rounded-full ${c.working ? 'bg-muted motion-safe:animate-pulse' : 'bg-red-500'}`} />
            {c.working ? (
              <p>
                Trying again
                <Ellipsis />
              </p>
            ) : (
              <p className="min-w-0">
                {whyFailed(c.failed)}.{' '}
                <button type="button" onClick={onRetry} disabled={adding} title="Have Claude file it again" className={`${LINK} disabled:opacity-40`}>
                  Try again
                </button>
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2.5">
        <motion.div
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
            rows
          />
        </motion.div>
        {c.reason && (
          <Field label="Why">
            <p className="py-0.5 font-content italic leading-snug text-muted">{c.reason}</p>
          </Field>
        )}
        <Field label="From">
          <p className="py-0.5 leading-snug text-muted">
            <a href={c.url} target="_blank" rel="noreferrer" title={c.url} className={LINK}>
              {c.host}
            </a>
            {c.creator && <> · {creatorLabel(c.creator)}</>} · <span suppressHydrationWarning>{ago(c.capturedAt)}</span>
          </p>
        </Field>
        {file && (
          <Field label={c.kind === 'link' ? 'Preview' : CAPTURE_LABEL[c.kind]}>
            <p className="py-0.5 leading-snug text-muted">
              <a href={file} target="_blank" rel="noreferrer" title="Open at full size" className={`tabular-nums ${LINK}`}>
                {c.width && c.height ? `${c.width} × ${c.height}` : 'Open'} ↗
              </a>
            </p>
          </Field>
        )}
      </div>

      {/* Esc leaves the field, as it does the title, so the page's keys work again. */}
      <div className="-mt-2.5" onKeyDown={(e) => e.key === 'Escape' && (e.target as HTMLElement).blur()}>
        <NoteField value={c.note} onChange={(note) => onEdit({ note })} disabled={adding} />
      </div>
    </div>
  );
}

/** ⌘↵ adds from inside a field. */
export const addOnCommandEnter = (onAdd: () => void) => (e: React.KeyboardEvent) => {
  if (!(e.metaKey || e.ctrlKey) || e.key !== 'Enter') return;
  e.preventDefault();
  onAdd();
};
