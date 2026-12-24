'use client';

import { useEffect, useRef, useState } from 'react';

/** Even when pictures arrive late and together, they still come in one after another. */
const BETWEEN = 60;
let lastStart = -Infinity;

/**
 * One design on the wall. It settles in on its turn, or as soon as its picture has arrived
 * if that's later, so the wall never opens on empty boxes.
 */
export function WallTile({ src, srcSet, sizes, aspect, turn }: { src: string; srcSet: string; sizes: string; aspect: number; turn: number }) {
  const img = useRef<HTMLImageElement>(null);
  const [delay, setDelay] = useState<number | null>(null);
  const placed = useRef(false);
  const arrived = () => {
    if (placed.current) return;
    placed.current = true;
    const now = performance.now();
    const start = turn === 0 ? now : Math.max(now, turn, lastStart + BETWEEN);
    lastStart = start;
    setDelay(start - now);
  };

  // A picture can finish loading before React is listening.
  useEffect(() => {
    if (img.current?.complete) arrived();
    // Once, on arrival: `arrived` ignores every later call.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-tile ${delay === null ? 'opacity-0' : 'animate-tile-in'}`}
      style={{ aspectRatio: aspect, animationDelay: delay === null ? undefined : `${Math.round(delay)}ms` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={img}
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        alt=""
        // Lazy, so the wall for the other screen size (hidden) downloads nothing.
        loading="lazy"
        onLoad={arrived}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 rounded-tile shadow-[inset_0_0_0_1px_rgb(var(--tint)/0.08)]" />
    </div>
  );
}
