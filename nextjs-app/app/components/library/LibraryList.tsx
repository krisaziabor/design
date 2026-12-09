'use client';

import React, { memo } from 'react';
import type { LibraryItem } from '@/app/lib/library-types';
import { KIND_LABELS } from '@/app/lib/library-types';

export function hostOf(url: string | null) {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function formatDate(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Dense list: small thumb, title, category, kind, source, date. One row per item. */
export default function LibraryList({
  items,
  names,
  selectedId,
  cursorId,
  onOpen,
  onHover,
  why,
}: {
  items: LibraryItem[];
  /** Why each item is here (search results): shown under its title. */
  why?: Map<string, string>;
  names: Map<string, string>;
  selectedId: string | null;
  cursorId: string | null;
  onOpen: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  return (
    <ul className="border-t border-hairline">
      {items.map((it) => (
        <Row
          key={it.id}
          item={it}
          category={it.typeId ? names.get(it.typeId) ?? '' : ''}
          active={selectedId === it.id}
          cursor={cursorId === it.id}
          onOpen={onOpen}
          onHover={onHover}
          why={why?.get(it.id) ?? null}
        />
      ))}
    </ul>
  );
}

const Row = memo(function Row({
  item,
  category,
  active,
  cursor,
  onOpen,
  onHover,
  why,
}: {
  item: LibraryItem;
  why: string | null;
  category: string;
  active: boolean;
  cursor: boolean;
  onOpen: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const host = hostOf(item.url);
  return (
    <li
      data-item-id={item.id}
      className="border-b border-hairline [content-visibility:auto] [contain-intrinsic-size:auto_57px]"
      onMouseEnter={() => onHover(item.id)}
      onMouseLeave={() => onHover(null)}
    >
      <button
        type="button"
        onClick={() => onOpen(item.id)}
        className={`w-full grid grid-cols-[64px_minmax(0,1fr)] md:grid-cols-[64px_minmax(0,1fr)_160px_80px_160px_110px] items-center gap-4 px-2 py-2 text-left transition-colors duration-150 ease-out ${
          active ? 'bg-black/[0.05]' : cursor ? 'bg-black/[0.03]' : 'hover:bg-black/[0.02]'
        }`}
      >
        <span
          className="relative block h-10 w-16 overflow-hidden bg-well"
          style={{ borderRadius: 'var(--tile-radius, 4px)', boxShadow: 'inset 0 0 0 1px rgb(var(--tint) / var(--tile-border,0.07))' }}
        >
          {item.thumb && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.thumb} alt="" loading="lazy" decoding="async" draggable={false} className="h-full w-full object-cover" />
          )}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-content text-ink">{item.title}</span>
          {why && (
            <span className="block truncate font-content italic text-muted" title={why}>
              {why}
            </span>
          )}
        </span>
        <span className="hidden md:block truncate text-muted">{category}</span>
        <span className="hidden md:block truncate text-muted">{KIND_LABELS[item.kind]}</span>
        <span className="hidden md:block truncate text-muted">{host ?? item.fileType.toUpperCase()}</span>
        <span className="hidden md:block text-right tabular-nums text-muted">{formatDate(item.dateAdded)}</span>
      </button>
    </li>
  );
});
