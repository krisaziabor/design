'use client';

import React from 'react';
import type { LibraryItem } from '@/app/lib/library-types';
import { hostOf } from '@/app/lib/related';
import { FootnoteNumber } from './Footnote';

/**
 * A collection's resources, as rows: a small picture, the name, what kind of resource it is
 * and where. They're things to go to, so a row opens its source, as on the Resources page.
 */
export default function CollectionResources({
  items,
  heading,
  lit,
  notes,
  add,
  onOpen,
  onHover,
}: {
  items: LibraryItem[];
  /** “Resources” over them, when there's something else on the page. */
  heading?: boolean;
  /** One to pick out, while the words that lead to it are pointed at. */
  lit?: string | null;
  /** Footnote numbers, by item. */
  notes?: Map<string, number>;
  /** A way to add more, for the owner. With it, the section is there even while it's empty. */
  add?: React.ReactNode;
  onHover?: (id: string | null) => void;
  /** For the few with nowhere to go. */
  onOpen: (id: string) => void;
}) {
  if (!items.length && !add) return null;
  const row =
    'group grid w-full grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-4 px-2 py-2 text-left outline-none transition-colors duration-150 ease-out hover:bg-black/[0.02] focus-visible:bg-black/[0.03]';
  return (
    <section className={heading ? 'mt-12' : undefined} aria-label="Resources">
      {(heading || add) && (
        <div className="mb-2 flex items-baseline justify-between gap-4">
          <h2 className="flex items-baseline gap-2 font-content italic text-muted">
            Resources
            {items.length > 0 && <span className="font-sans not-italic tabular-nums text-muted/70">{items.length}</span>}
          </h2>
          {add}
        </div>
      )}
      <ul className="border-t border-hairline">
        {items.map((it) => {
          const note = notes?.get(it.id);
          const inner = (
            <>
              <span className="relative block h-10 w-16 overflow-hidden rounded-tile bg-well shadow-[inset_0_0_0_1px_rgb(var(--tint)/0.07)]">
                {it.thumb && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.thumb} alt="" loading="lazy" decoding="async" draggable={false} className="h-full w-full object-cover" />
                )}
              </span>
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate font-content text-ink">{it.title}</span>
                {note !== undefined && <FootnoteNumber n={note} lit={lit === it.id} />}
              </span>
              <span className="flex items-baseline gap-4 text-muted">
                <span className="hidden max-w-[220px] truncate sm:inline">{hostOf(it.url)}</span>
                <span className="hidden w-[80px] text-right md:inline">{it.resourceGroup}</span>
                {it.url && (
                  <span aria-hidden className="transition-colors duration-150 ease-out group-hover:text-ink">
                    ↗
                  </span>
                )}
              </span>
            </>
          );
          return (
            <li key={it.id} data-item-id={it.id} onMouseEnter={() => onHover?.(it.id)} onMouseLeave={() => onHover?.(null)} className={`border-b border-hairline transition-colors duration-150 ease-out ${lit === it.id ? 'bg-black/[0.05]' : ''}`}>
              {it.url ? (
                <a href={it.url} target="_blank" rel="noopener noreferrer" className={row}>
                  {inner}
                </a>
              ) : (
                <button type="button" onClick={() => onOpen(it.id)} className={row}>
                  {inner}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
