'use client';

import React, { memo, useEffect, useRef, useState } from 'react';
import type { LibraryItem } from '@/app/lib/library-types';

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
  const imgRef = useRef<HTMLImageElement>(null);
  // Images can finish loading before hydration attaches onLoad; catch those too.
  useEffect(() => {
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) setLoaded(true);
  }, []);
  const animate = index < ANIMATED_TILES;

  return (
    <div
      className={`group flex flex-col gap-1.5 min-w-0 [content-visibility:auto] [contain-intrinsic-size:auto_220px] ${animate ? 'animate-tile-in' : ''}`}
      style={animate ? { animationDelay: `${index * STAGGER_MS}ms` } : undefined}
    >
      <button
        type="button"
        onClick={() => onOpen(item.id)}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        className={`relative block w-full aspect-[4/3] overflow-hidden rounded-[3px] bg-off-white-dark outline-none transition-shadow duration-150 ease-out focus-visible:ring-2 focus-visible:ring-accent/60 ${
          selected ? 'ring-2 ring-accent/70' : ''
        }`}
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
            className={`absolute inset-0 h-full w-full ${item.kind === 'image' && item.fileType === 'svg' ? 'object-contain p-4' : 'object-cover'} transition-opacity duration-200 ease-out ${
              loaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-[13px] text-muted">{item.fileType.toUpperCase()}</span>
        )}

        {/* Video plays only while hovered; nothing loads until then. */}
        {item.video && hovered && (
          <video
            src={item.video}
            muted
            loop
            playsInline
            autoPlay
            preload="auto"
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}

        {item.kind === 'video' && !hovered && (
          <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/40 px-1.5 py-[1px] text-[11px] text-white/90 backdrop-blur-sm">
            ▶
          </span>
        )}
      </button>

      <div className="flex items-baseline gap-2 min-w-0 px-0.5">
        <span className="truncate text-[13px] text-muted group-hover:text-ink transition-colors duration-150 ease-out">{item.title}</span>
        {(pinned || canPin) && (
          <button
            type="button"
            onClick={() => onTogglePin(item.id)}
            className={`ml-auto shrink-0 text-[12px] transition-opacity duration-150 ease-out ${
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
