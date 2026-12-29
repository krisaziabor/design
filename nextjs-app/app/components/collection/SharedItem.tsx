'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AnnotationLayer, useAnnotate } from '@/app/components/element/Annotations';
import NoteList from '@/app/components/element/NoteList';
import { Media, usePreloadStills, Zoom } from '@/app/components/element/ElementMedia';
import { spokenTitle } from '@/app/lib/collection-page';
import { toast } from '@/app/components/shell/toast';
import type { LibraryItem } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import type { Note } from '@/app/lib/notes';
import { hostOf } from '@/app/lib/related';

const quiet =
  'flex h-7 min-w-7 items-center justify-center rounded-box px-1.5 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink disabled:pointer-events-none disabled:opacity-35';
const link = 'underline decoration-black/20 underline-offset-[3px] transition-colors duration-150 ease-out hover:decoration-ink';

const NONE: Note[] = [];
const copyColor = (hex: string) =>
  navigator.clipboard.writeText(hex).then(
    () => toast.success(`${hex} copied`),
    () => toast.error('Couldn’t copy'),
  );

/**
 * One item of a shared collection, large: the picture, what it is, who made it, where it's from,
 * and the notes on it. Clips loop and areas light up as they do for the owner; nothing can be written.
 */
export default function SharedItem({
  item,
  notes = NONE,
  position,
  neighbors,
  onPrev,
  onNext,
  onClose,
}: {
  item: LibraryItem;
  notes?: Note[];
  position: { index: number; total: number } | null;
  /** Either side of it, to have ready. */
  neighbors: (LibraryItem | undefined)[];
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
  onClose: () => void;
}) {
  const [zoom, setZoom] = useState(false);
  const annotate = useAnnotate(item, notes);
  usePreloadStills(neighbors);
  const title = spokenTitle(item.title);
  const host = hostOf(item.url);
  const by = item.creator?.name || item.creator?.handle;
  const caption = item.caption && item.caption !== item.title ? item.caption : null;
  const about = Boolean(title || by || host || caption || notes.length);

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-off-white text-[14px] leading-[1.4] text-ink">
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-hairline px-2.5">
        <button type="button" className={quiet} onClick={onPrev ?? undefined} disabled={!onPrev} aria-label="Previous" title="Previous  ←">
          <Icon d="m4 10 4-4 4 4" />
        </button>
        <button type="button" className={quiet} onClick={onNext ?? undefined} disabled={!onNext} aria-label="Next" title="Next  →">
          <Icon d="m4 6 4 4 4-4" />
        </button>
        {position && (
          <span className="ml-1 tabular-nums text-muted" aria-live="polite">
            {position.index + 1} of {position.total}
          </span>
        )}
        <span className="flex-1" />
        <button type="button" className={quiet} onClick={onClose} aria-label="Close" title="Close  esc">
          <Icon d="m4 4 8 8M12 4l-8 8" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
        <div className={`min-w-0 shrink-0 md:h-auto md:min-h-0 md:flex-1 md:shrink ${about ? 'h-[62vh]' : 'h-full'}`}>
          <motion.div
            key={item.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            className="flex h-full w-full items-center justify-center p-4 md:p-8"
          >
            <Media
              item={item}
              onZoom={() => setZoom(true)}
              overlay={annotate.canAnnotate && notes.length ? <AnnotationLayer a={annotate} /> : null}
              mediaRef={annotate.setMediaEl}
              clip={annotate.clip}
            />
          </motion.div>
        </div>
        {about && (
          <aside className="flex w-full shrink-0 flex-col gap-3 border-t border-hairline px-5 pb-10 pt-5 md:min-h-0 md:w-[380px] md:overflow-y-auto md:border-l md:border-t-0">
            {title && <h2 className="break-words font-content">{title}</h2>}
            {caption && <p className="whitespace-pre-line break-words font-content text-muted">{caption}</p>}
            {(by || host) && (
              <dl className="grid grid-cols-[72px_minmax(0,1fr)] gap-y-1">
                {by && (
                  <>
                    <dt className="text-muted">Creator</dt>
                    <dd className="truncate">
                      {item.creator?.url ? (
                        <a href={item.creator.url} target="_blank" rel="noopener noreferrer" className={link}>
                          {by}
                        </a>
                      ) : (
                        by
                      )}
                    </dd>
                  </>
                )}
                {host && (
                  <>
                    <dt className="text-muted">Source</dt>
                    <dd className="truncate">
                      <a href={item.url!} target="_blank" rel="noopener noreferrer" className={link}>
                        {host}
                      </a>{' '}
                      <span aria-hidden className="text-muted">
                        ↗
                      </span>
                    </dd>
                  </>
                )}
              </dl>
            )}
            {notes.length > 0 && (
              <section className={`flex flex-col gap-2 ${title || by || host || caption ? 'mt-5' : ''}`}>
                <p className="text-muted">Notes</p>
                <NoteList a={annotate} color={{ title: (hex) => `Copy ${hex}`, onClick: copyColor }} />
              </section>
            )}
          </aside>
        )}
      </div>
      <Zoom item={zoom ? item : null} onClose={() => setZoom(false)} />
    </div>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}
