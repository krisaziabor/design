'use client';

import { useEffect, useRef, useState } from 'react';
import { SIGNIN_WIDTHS } from './widths';
import { OPENING } from './opening';
import type { WallTileData } from './wall-layout';

const SIZES = '(min-width: 1024px) calc((100vw - 440px) / 3), 33vw';
const media = (file: string) => `/signin/media/${file}`;

/** Even when pictures arrive late and together, they still come in one after another. */
let lastStart = -Infinity;

/**
 * One design on the wall. It settles in on its turn (ms after `origin`), or as soon as its
 * picture has arrived if that's later, so the wall never opens on empty boxes. A video plays
 * over its cover, silent and looping, while it's on screen.
 */
export function WallTile({ design, turn, origin = 0 }: { design: WallTileData; turn: number; origin?: number }) {
  const { file, aspect, video } = design;
  const img = useRef<HTMLImageElement>(null);
  const [delay, setDelay] = useState<number | null>(null);
  const settled = useRef(false);
  const arrived = () => {
    if (settled.current) return;
    settled.current = true;
    const now = performance.now();
    const start = turn === 0 ? now : Math.max(now, origin + turn, lastStart + OPENING.between);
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
      className={`relative overflow-hidden rounded-tile ${delay === null ? 'opacity-0' : 'animate-tile-in'}`}
      style={{ aspectRatio: aspect, animationDelay: delay === null ? undefined : `${Math.round(delay)}ms` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={img}
        src={`${media(file)}?w=960`}
        srcSet={SIGNIN_WIDTHS.map((w) => `${media(file)}?w=${w} ${w}w`).join(', ')}
        sizes={SIZES}
        alt=""
        draggable={false}
        // Lazy, so designs a phone doesn't show download nothing.
        loading="lazy"
        onLoad={arrived}
        className="absolute inset-0 h-full w-full object-cover"
      />
      {/* After the cover, so the pictures come first. */}
      {video && delay !== null && <SilentLoop src={media(video)} />}
      <div className="absolute inset-0 rounded-tile shadow-[inset_0_0_0_1px_rgb(var(--tint)/0.08)]" />
    </div>
  );
}

/** Starts loading once it's on screen and pauses off it. With reduced motion, or a browser saving data, the cover stays. */
function SilentLoop({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    let visible = false;
    const update = () => {
      if (visible && !still.matches && !saving) {
        // Browsers only start a video by themselves when it's muted.
        v.muted = true;
        v.play().catch(() => {});
      } else {
        v.pause();
        if (still.matches) setPlaying(false);
      }
    };
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      update();
    });
    seen.observe(v);
    still.addEventListener('change', update);
    return () => {
      seen.disconnect();
      still.removeEventListener('change', update);
    };
  }, []);

  return (
    <video
      ref={ref}
      src={src}
      muted
      loop
      playsInline
      preload="none"
      disablePictureInPicture
      tabIndex={-1}
      onPlaying={() => setPlaying(true)}
      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ease-out ${playing ? '' : 'opacity-0'}`}
    />
  );
}
