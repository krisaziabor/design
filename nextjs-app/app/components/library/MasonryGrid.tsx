'use client';

import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { LibraryItem } from '@/app/lib/library-types';

/**
 * Masonry: a rigid column grid where each tile keeps its media's own aspect ratio.
 * Items are placed in order into whichever column is currently shortest, so recency
 * still reads left-to-right, top-to-bottom.
 */

export const MIN_COLUMN_WIDTH = 220;
export const GAP = 12;
/** Clamp extreme ratios so a single very tall or very wide item can't dominate. */
const MIN_ASPECT = 0.56; // ~9:16
const MAX_ASPECT = 2.4;
const FALLBACK_ASPECT = 4 / 3;
/** Height of any caption row under each tile, in px (for balancing columns). Titles are hidden. */
const CAPTION_PX = 0;

export function tileAspect(item: LibraryItem): number {
  const a = item.aspect ?? FALLBACK_ASPECT;
  return Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, a));
}

function columnCountFor(width: number) {
  return Math.max(2, Math.min(6, Math.floor((width + GAP) / (MIN_COLUMN_WIDTH + GAP))));
}

export default function MasonryGrid<T extends LibraryItem>({
  items,
  renderItem,
}: {
  items: T[];
  renderItem: (item: T, index: number) => React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Server render assumes 4 columns; corrected before first paint on the client.
  const [width, setWidth] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const columns = width ? columnCountFor(width) : 4;
  const colWidth = width ? (width - GAP * (columns - 1)) / columns : MIN_COLUMN_WIDTH;

  const layout = useMemo(() => {
    const cols: { item: T; index: number }[][] = Array.from({ length: columns }, () => []);
    const heights = new Array(columns).fill(0);
    items.forEach((item, index) => {
      let target = 0;
      for (let c = 1; c < columns; c++) if (heights[c] < heights[target] - 1) target = c;
      cols[target].push({ item, index });
      heights[target] += colWidth / tileAspect(item) + CAPTION_PX + GAP;
    });
    return cols;
  }, [items, columns, colWidth]);

  return (
    <div ref={ref} className="flex items-start" style={{ gap: GAP }}>
      {layout.map((col, c) => (
        <div key={c} className="flex-1 min-w-0 flex flex-col" style={{ gap: GAP }}>
          {col.map(({ item, index }) => (
            <React.Fragment key={item.id}>{renderItem(item, index)}</React.Fragment>
          ))}
        </div>
      ))}
    </div>
  );
}
