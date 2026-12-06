'use client';

import React, { memo, useCallback, useState } from 'react';
import type { LibraryItem } from '@/app/lib/library-types';
import { tileAspect } from './MasonryGrid';

/** Only the first screenful animates in; the rest just appear (fast > fancy). */
const ANIMATED_TILES = 24;
const STAGGER_MS = 14;

function LibraryTile({
  item,
  index,
  selected,
  pinned,
  canPin,
  onOpen,
  onTogglePin,
}: {
  item: LibraryItem;
  index: number;
  selected: boolean;
  pinned: boolean;
  canPin: boolean;
  onOpen: (id: string) => void;
  onTogglePin: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // Images can finish loading before onLoad is attached (hydration, or a tile moving
  // between masonry columns); check on attach so they never stay invisible.
  const imgRef = useCallback((el: HTMLImageElement | null) => {
    if (el?.complete && el.naturalWidth > 0) setLoaded(true);
  }, []);
  const animate = index < ANIMATED_TILES;
  const isSvg = item.fileType === 'svg';

  return (
    <div
      className={`group flex flex-col gap-1.5 min-w-0 [content-visibility:auto] ${animate ? 'animate-tile-in' : ''}`}
      style={animate ? { animationDelay: `${index * STAGGER_MS}ms` } : undefined}
    >
      <button
        type="button"
        onClick={() => onOpen(item.id)}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        style={{ aspectRatio: tileAspect(item) }}
        className="relative block w-full overflow-hidden rounded-tile bg-well outline-none"
        aria-label={item.title}
      >
        {item.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={imgRef}
            src={item.thumb}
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
          className={`pointer-events-none absolute inset-0 rounded-tile ring-1 ring-inset transition-shadow duration-150 ease-out ${
            selected ? 'ring-2 ring-ink/70' : 'ring-black/[0.07] group-focus-visible:ring-ink/50'
          }`}
        />
      </button>

      <div className="flex items-baseline gap-2 min-w-0 px-px h-5">
        <span className="truncate text-muted group-hover:text-ink transition-colors duration-150 ease-out">{item.title}</span>
        {(pinned || canPin) && (
          <button
            type="button"
            onClick={() => onTogglePin(item.id)}
            className={`ml-auto shrink-0 transition-opacity duration-150 ease-out ${
              pinned ? 'text-accent opacity-100' : 'text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-ink'
            }`}
            aria-label={pinned ? 'Unpin' : 'Pin to top'}
            title={pinned ? 'Unpin' : 'Pin to top'}
          >
            {pinned ? 'Pinned' : 'Pin'}
          </button>
        )}
      </div>
    </div>
  );
}

export default memo(LibraryTile);
