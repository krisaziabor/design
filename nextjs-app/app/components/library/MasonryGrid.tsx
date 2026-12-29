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

export function tileAspect(item: LibraryItem): number {
  const a = item.aspect ?? FALLBACK_ASPECT;
  return Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, a));
}

/** Which column each item goes in: whichever is shortest when its turn comes. */
export function intoColumns<T extends LibraryItem>(items: T[], columns: number, colWidth: number, gap = GAP, captionPx = 0): { item: T; index: number; top: number }[][] {
  const cols: { item: T; index: number; top: number }[][] = Array.from({ length: columns }, () => []);
  const heights = new Array<number>(columns).fill(0);
  items.forEach((item, index) => {
    let target = 0;
    for (let c = 1; c < columns; c++) if (heights[c] < heights[target] - 1) target = c;
    cols[target].push({ item, index, top: heights[target] });
    heights[target] += colWidth / tileAspect(item) + captionPx + gap;
  });
  return cols;
}

export function columnCountFor(width: number, minCol: number, gap: number) {
  return Math.max(2, Math.min(8, Math.floor((width + gap) / (minCol + gap))));
}

export default function MasonryGrid<T extends LibraryItem>({
  items,
  renderItem,
  minColumnWidth = MIN_COLUMN_WIDTH,
  gap = GAP,
  captionPx = 0,
  columns: fixedColumns = 0,
}: {
  items: T[];
  /** colWidth: how wide each tile is drawn, in CSS pixels. */
  renderItem: (item: T, index: number, colWidth: number) => React.ReactNode;
  minColumnWidth?: number;
  gap?: number;
  /** Height of a caption row under each tile, for balancing columns. */
  captionPx?: number;
  /** A fixed column count; 0 fits as many as minColumnWidth allows. */
  columns?: number;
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

  const columns = fixedColumns || (width ? columnCountFor(width, minColumnWidth, gap) : 4);
  const colWidth = width ? (width - gap * (columns - 1)) / columns : minColumnWidth;

  const layout = useMemo(() => intoColumns(items, columns, colWidth, gap, captionPx), [items, columns, colWidth, captionPx, gap]);

  return (
    <div ref={ref} className="flex items-start" style={{ gap }}>
      {layout.map((col, c) => (
        <div key={c} className="flex-1 min-w-0 flex flex-col" style={{ gap }}>
          {col.map(({ item, index }) => (
            <React.Fragment key={item.id}>{renderItem(item, index, colWidth)}</React.Fragment>
          ))}
        </div>
      ))}
    </div>
  );
}
