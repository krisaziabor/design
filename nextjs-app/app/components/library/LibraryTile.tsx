'use client';

import React, { memo, useCallback, useState } from 'react';
import type { LibraryItem } from '@/app/lib/library-types';
import { FootnoteNumber } from '@/app/components/collection/Footnote';
import { tileAspect } from './MasonryGrid';

/** Only the first screenful animates in; the rest just appear (fast > fancy). */
const ANIMATED_TILES = 24;
const STAGGER_MS = 14;
export const CAPTION_PX = 26;

/** Widths Sanity resizes to for grid tiles; the browser picks one from the tile's size and the screen's density. */
const TILE_WIDTHS = [320, 400, 480, 560, 640, 720, 800, 960, 1120, 1280, 1600, 2048, 2560];

/** The original's pixel width, read from its /media URL (…-1200x800.jpg). */
const originalWidth = (src: string | null) => Number(src?.match(/-(\d+)x\d+\.[a-z0-9]+(?:\?|$)/)?.[1]) || null;

/** srcset for a resizable tile: every width up to the original's, so big tiles get sharp images. */
export function tileSrcSet(item: LibraryItem) {
  if (!item.resizable || !item.thumb) return undefined;
  const max = originalWidth(item.image) ?? originalWidth(item.thumb);
  const widths = TILE_WIDTHS.filter((w) => !max || w < max);
  if (max && max <= 2560) widths.push(max);
  return widths.map((w) => `${item.thumb!.replace(/([?&])w=\d+/, `$1w=${w}`)} ${w}w`).join(', ');
}

/**
 * Radius and border strength come from CSS variables set on the grid wrapper
 * (--tile-radius, --tile-border) so the dials can tune them without re-rendering tiles.
 */
function LibraryTile({
  item,
  index,
  selected,
  cursor,
  pinned,
  canPin,
  caption,
  aspect,
  displayWidth,
  settled,
  onOpen,
  onTogglePin,
  onHover,
  stack,
  notes,
  noteLit,
}: {
  item: LibraryItem;
  /** Its footnote numbers in a collection's introduction, with spaces between (a stack can have several). */
  notes?: string;
  /** The words that lead here are being pointed at. */
  noteLit?: boolean;
  /** How many items share this one's source (it leads the stack). */
  stack?: number;
  index: number;
  selected: boolean;
  /** Keyboard cursor is on this tile. */
  cursor: boolean;
  pinned: boolean;
  canPin: boolean;
  /** Show the title under the tile. */
  caption: boolean;
  /** Fixed aspect (uniform grid); defaults to the media's own. */
  aspect?: number;
  /** How wide the tile is drawn, in CSS pixels; picks the image size. */
  displayWidth?: number;
  /** Already on the wall (it's being shuffled): no entrance. */
  settled?: boolean;
  onOpen: (id: string) => void;
  onTogglePin: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // Images can finish loading before onLoad is attached (hydration, or a tile moving
  // between masonry columns); check on attach so they never stay invisible.
  const imgRef = useCallback((el: HTMLImageElement | null) => {
    if (el?.complete && el.naturalWidth > 0) setLoaded(true);
  }, []);
  const animate = index < ANIMATED_TILES && !settled;
  const isSvg = item.fileType === 'svg';
  const ring = selected
    ? 'inset 0 0 0 2px rgba(63,63,63,0.7)'
    : cursor
      ? 'inset 0 0 0 1.5px rgba(63,63,63,0.55)'
      : 'inset 0 0 0 1px rgb(var(--tint) / var(--tile-border,0.07))';

  return (
    <div
      data-item-id={item.id}
      className={`group relative min-w-0 [content-visibility:auto] ${animate ? 'animate-tile-in' : ''}`}
      style={animate ? { animationDelay: `${index * STAGGER_MS}ms` } : undefined}
      onMouseEnter={() => {
        setHovered(true);
        onHover(item.id);
      }}
      onMouseLeave={() => {
        setHovered(false);
        onHover(null);
      }}
    >
      <button
        type="button"
        onClick={() => onOpen(item.id)}
        style={{ aspectRatio: aspect ?? tileAspect(item), borderRadius: 'var(--tile-radius, 4px)' }}
        className="relative block w-full overflow-hidden bg-well outline-none"
        aria-label={stack && stack > 1 ? `${item.title}, 1 of ${stack} from this source` : item.title}
      >
        {item.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={imgRef}
            src={item.thumb}
            srcSet={tileSrcSet(item)}
            sizes={displayWidth ? `${Math.ceil(displayWidth)}px` : undefined}
            alt=""
            loading={index < 12 ? 'eager' : 'lazy'}
            decoding="async"
            draggable={false}
            onLoad={() => setLoaded(true)}
            onError={() => setLoaded(true)}
            className={`absolute inset-0 h-full w-full ${isSvg ? 'object-contain p-6' : 'object-cover'} transition-opacity duration-200 ease-out ${
              loaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-muted">{item.fileType.toUpperCase()}</span>
        )}

        {/* Video plays only while hovered; nothing loads until then. */}
        {item.video && hovered && (
          <video src={item.video} muted loop playsInline autoPlay preload="auto" className="absolute inset-0 h-full w-full object-cover" />
        )}

        {/* Hairline border drawn over the media so it reads on light and dark images alike. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 transition-shadow duration-150 ease-out"
          style={{ borderRadius: 'var(--tile-radius, 4px)', boxShadow: ring }}
        />
      </button>

      {/* A stack: items saved from the same source. Open it to step through them. */}
      {stack !== undefined && stack > 1 && (
        <span
          className="pointer-events-none absolute left-2 top-2 flex h-6 items-center gap-1 rounded-box border border-black/[0.08] bg-off-white/85 px-1.5 tabular-nums text-ink backdrop-blur-sm"
          aria-hidden
        >
          <StackIcon />
          {stack}
        </span>
      )}

      {caption && (
        <p className="truncate pt-1.5 font-content text-muted" style={{ height: CAPTION_PX }} title={item.title}>
          {item.title}
        </p>
      )}

      {/* Top right: Pin on hover (it stays once pinned), then its footnote numbers. */}
      <div className="pointer-events-none absolute right-2 top-2 flex items-start gap-1">
        {(pinned || canPin) && (
          <button
            type="button"
            onClick={() => onTogglePin(item.id)}
            className={`pointer-events-auto h-6 px-2 rounded-box border backdrop-blur-sm transition-opacity duration-150 ease-out ${
              pinned
                ? 'opacity-100 border-black/[0.16] bg-off-white/90 text-ink'
                : 'touch:hidden opacity-0 group-hover:opacity-100 focus-visible:opacity-100 border-black/[0.08] bg-off-white/85 text-muted hover:text-ink'
            }`}
            aria-label={pinned ? 'Unpin' : 'Pin to top'}
            title={pinned ? 'Unpin  p' : 'Pin to top  p'}
          >
            {pinned ? 'Pinned' : 'Pin'}
          </button>
        )}
        {notes?.split(' ').map((n) => <FootnoteNumber key={n} n={Number(n)} lit={noteLit || hovered} />)}
      </div>
    </div>
  );
}

function StackIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
      <rect x="1.5" y="3.5" width="7" height="7" rx="1.2" stroke="currentColor" />
      <path d="M3.5 1.5h5.8a1.2 1.2 0 0 1 1.2 1.2v5.8" stroke="currentColor" strokeLinecap="round" />
    </svg>
  );
}

export default memo(LibraryTile);
