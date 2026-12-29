'use client';

/* ─────────────────────────────────────────────────────────
 * AN ITEM'S PICTURE, LARGE
 *
 * The media half of the detail view: a still, video, PDF, site preview or
 * YouTube player, and the full-size zoom. Drawn by ElementView for the owner
 * and by a shared collection for visitors, so it knows nothing of notes or filing.
 * ───────────────────────────────────────────────────────── */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import type { LibraryItem } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { hostOf } from '@/app/lib/related';
import type { VideoClip } from './Annotations';
import { MIN_CLIP, noteWhen } from '@/app/lib/notes';

const youtubeId = (url: string | null) => url?.match(/(?:youtube\.com\/.*[?&]v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/)?.[1] ?? null;

/** The best still for a given width: a resized copy of the image, else the original file, else the grid thumb. */
export function stillSrc(item: LibraryItem, width: number) {
  if (item.kind === 'gif' || item.fileType === 'svg') return item.file ?? item.image ?? item.thumb;
  if (item.image) return `${item.image}?w=${width}&fit=max&auto=format&q=95`;
  return item.file && item.kind === 'image' ? item.file : item.thumb;
}

const STILL_WIDTHS = [1280, 1600, 2000, 2560, 3200, 3840];

/**
 * srcset for the large still: widths up to the original's, so a wide panel on a retina
 * screen gets the full-size image rather than a stretched 2000px copy.
 */
function stillSrcSet(item: LibraryItem) {
  if (!item.image || item.kind === 'gif' || item.fileType === 'svg') return undefined;
  const max = Number(item.image.match(/-(\d+)x\d+\.[a-z0-9]+$/)?.[1]) || null;
  const widths = STILL_WIDTHS.filter((w) => !max || w < max);
  if (max && max <= 3840) widths.push(max);
  return widths.map((w) => `${item.image}?w=${w}&fit=max&auto=format&q=95 ${w}w`).join(', ');
}

/** Full-resolution source for the zoom view. */
function originalSrc(item: LibraryItem) {
  if (item.kind === 'gif' || item.fileType === 'svg') return item.file ?? item.image;
  return item.image ?? (item.kind === 'image' ? item.file : null) ?? item.thumb;
}

const FORMAT: Record<string, string> = { url: 'Link', youtube: 'YouTube', jpg: 'JPEG', jpeg: 'JPEG' };
export const formatOf = (item: LibraryItem) => FORMAT[item.fileType] ?? (item.fileType ? item.fileType.toUpperCase() : '—');

// ── Media ──────────────────────────────────────────────────

/** Width of the large still: about the media area at 2x. */
const STILL_W = 2000;

const FRAME = 'rounded-tile shadow-[0_0_0_1px_rgba(0,0,0,0.06)]';

/**
 * A box with the item's exact aspect ratio, as large as fits the area. Known up front,
 * so nothing shifts while the full image loads over the grid thumbnail.
 */
function Fitted({
  aspect,
  children,
  className = '',
  below,
  belowHeight = 40,
}: {
  aspect: number;
  children: React.ReactNode;
  className?: string;
  /** A row under the box (video controls), kept to the box's width, with `belowHeight` px set aside for it. */
  below?: React.ReactNode;
  belowHeight?: number;
}) {
  const room = below ? `(100cqh - ${belowHeight}px)` : '100cqh';
  const width = `min(100cqw, calc(${room} * ${aspect}))`;
  return (
    <div className="flex h-full w-full flex-col items-center justify-center [container-type:size]">
      <div className={`relative overflow-hidden bg-well ${FRAME} ${className}`} style={{ aspectRatio: aspect, width }}>
        {children}
      </div>
      {below && <div style={{ width }}>{below}</div>}
    </div>
  );
}

export function Media({
  item,
  onZoom,
  overlay,
  mediaRef,
  annotating,
  clip,
}: {
  item: LibraryItem;
  onZoom: () => void;
  annotating?: boolean;
  /** The clip being chosen for a note, or a note's clip looping. */
  clip?: VideoClip | null;
  /** Marked areas and the annotation tools, laid exactly over the image or video. */
  overlay?: React.ReactNode;
  mediaRef?: (el: HTMLImageElement | HTMLVideoElement | null) => void;
}) {
  const [src, setSrc] = useState<string | null>(() => stillSrc(item, STILL_W));
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  // How wide the still is drawn, so the browser picks a sharp enough size from the srcset.
  const [drawnW, setDrawnW] = useState(0);
  const boxRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setDrawnW(Math.ceil(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [item.id, src, failed]);
  useEffect(() => {
    setSrc(stillSrc(item, STILL_W));
    setLoaded(false);
    setFailed(false);
  }, [item]);

  const fit = 'max-h-full max-w-full object-contain';

  const yt = item.fileType === 'youtube' ? youtubeId(item.url) : null;
  if (yt) {
    return (
      <Fitted aspect={16 / 9} className="max-w-[1100px]">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${yt}`}
          // YouTube won’t play without knowing which site it’s on. This sends the site’s address only, never the page’s.
          referrerPolicy="strict-origin"
          title={item.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="absolute inset-0 h-full w-full"
        />
      </Fitted>
    );
  }

  if (item.video && !failed) {
    return <VideoPlayer key={item.video} item={item} src={item.video} onError={() => setFailed(true)} overlay={overlay} mediaRef={mediaRef} annotating={annotating} clip={clip} />;
  }

  if (item.kind === 'pdf' && item.file) {
    return <iframe src={item.file} title={item.title} className={`h-full w-full max-w-[960px] ${FRAME} bg-white`} />;
  }

  // A website: its screenshot is only a preview of the site, so it leads to the site (and
  // softens on hover). Posts on X, Are.na… keep their media: that's the content. Marking an
  // area for a note shows the plain, zoomable image.
  if (isSitePreview(item) && !annotating && !failed) {
    return <SitePreview item={item} src={src ?? item.thumb!} onError={() => setFailed(true)} overlay={overlay} />;
  }

  if (src && !failed) {
    const onError = () => {
      if (item.thumb && src !== item.thumb) setSrc(item.thumb);
      else setFailed(true);
    };
    // Known shape: show the cached grid thumbnail at once, then fade the full image in over it.
    if (item.aspect) {
      return (
        <Fitted aspect={item.aspect} className="group/media cursor-zoom-in">
          <button ref={boxRef} type="button" onClick={onZoom} className="absolute inset-0 block h-full w-full" aria-label="Zoom image">
            {item.thumb && item.thumb !== src && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.thumb} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={mediaRef}
              key={src}
              src={src}
              srcSet={drawnW && src === stillSrc(item, STILL_W) ? stillSrcSet(item) : undefined}
              sizes={drawnW ? `${drawnW}px` : undefined}
              alt={item.title}
              decoding="async"
              fetchPriority="high"
              onLoad={() => setLoaded(true)}
              onError={onError}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-150 ease-out ${loaded || !item.thumb ? 'opacity-100' : 'opacity-0'}`}
            />
          </button>
          {overlay}
        </Fitted>
      );
    }
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img key={src} src={src} alt={item.title} onClick={onZoom} onError={onError} className={`${fit} ${FRAME} cursor-zoom-in bg-well`} />
    );
  }

  if (failed && item.video) {
    return (
      <div className="flex max-h-full flex-col items-center gap-2">
        {item.thumb && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.thumb} alt={item.title} className={`min-h-0 ${fit} ${FRAME}`} />
        )}
        <Unplayable item={item} />
      </div>
    );
  }

  return <Placeholder item={item} />;
}

const clock = (secs: number) => {
  if (!Number.isFinite(secs) || secs < 0) secs = 0;
  const s = Math.floor(secs % 60).toString().padStart(2, '0');
  const m = Math.floor((secs / 60) % 60);
  const h = Math.floor(secs / 3600);
  return h ? `${h}:${m.toString().padStart(2, '0')}:${s}` : `${m}:${s}`;
};

/**
 * The library's own video controls (no browser chrome): elapsed / total on the left;
 * Pause, Restart and Mute on the right; a timeline you can click or drag to scrub.
 * Click the video or press Space to play / pause, `m` to mute. Starts muted and looping.
 * With a clip (one being chosen for a note, or a note's), it loops inside that stretch.
 */
function VideoPlayer({
  item,
  src,
  onError,
  overlay,
  mediaRef,
  annotating,
  clip,
}: {
  item: LibraryItem;
  src: string;
  onError: () => void;
  overlay?: React.ReactNode;
  mediaRef?: (el: HTMLVideoElement | null) => void;
  /** A tool is on: show the paused frame at full strength. */
  annotating?: boolean;
  clip?: VideoClip | null;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);
  const [duration, setDuration] = useState(0);
  const [aspect, setAspect] = useState(item.aspect ?? 16 / 9);

  const toggle = useCallback(() => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  }, []);
  const toggleMute = useCallback(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  }, []);

  // The video can load its metadata before React is listening (it's in the server HTML).
  useEffect(() => {
    const v = ref.current;
    if (!v || v.readyState < 1) return;
    setDuration(v.duration);
    setPlaying(!v.paused);
    if (!item.aspect && v.videoWidth && v.videoHeight) setAspect(v.videoWidth / v.videoHeight);
  }, [item.aspect]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.('input, textarea, select, button, a, [contenteditable="true"]')) return;
      if (e.key === ' ') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'm') {
        e.preventDefault();
        toggleMute();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, toggleMute]);

  const reduced = Boolean(item.reducedTo && item.url);
  return (
    <Fitted
      aspect={aspect}
      belowHeight={reduced ? 64 : 40}
      below={
        <>
          <VideoControls videoRef={ref} duration={duration} playing={playing} muted={muted} toggle={toggle} toggleMute={toggleMute} clip={clip ?? null} />
          {reduced && <FullQuality item={item} />}
        </>
      }
      className="group/media"
    >
      <video
        ref={(el) => {
          ref.current = el;
          mediaRef?.(el);
        }}
        src={src}
        poster={item.thumb ?? undefined}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        onClick={toggle}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          setDuration(v.duration);
          if (!item.aspect && v.videoWidth && v.videoHeight) setAspect(v.videoWidth / v.videoHeight);
        }}
        onDurationChange={(e) => setDuration(e.currentTarget.duration)}
        onError={onError}
        className={`absolute inset-0 h-full w-full cursor-pointer object-cover transition-opacity duration-200 ease-out ${playing || annotating ? '' : 'opacity-60'}`}
      />
      {overlay}
    </Fitted>
  );
}

/** Under a video whose source has a sharper copy, too big to save. */
function FullQuality({ item }: { item: LibraryItem }) {
  const host = hostOf(item.url);
  return (
    <p className="mt-1 h-5 truncate text-muted">
      Saved at {item.reducedTo}p ·{' '}
      <a
        href={item.url!}
        target="_blank"
        rel="noopener noreferrer"
        className="underline decoration-black/15 underline-offset-[3px] transition-colors duration-150 ease-out hover:text-ink hover:decoration-black/45"
      >
        Full quality on {host === 'x.com' || host === 'twitter.com' ? 'X' : host}
      </a>{' '}
      <span aria-hidden>↗</span>
    </p>
  );
}

type Drag = { kind: 'seek'; resume: boolean } | { kind: 'start' | 'end' };

/**
 * The timeline and buttons under a video. Reads the time every frame (not just the 4 a
 * second `timeupdate` gives), so the playhead moves smoothly and follows a drag exactly.
 */
function VideoControls({
  videoRef,
  duration,
  playing,
  muted,
  toggle,
  toggleMute,
  clip,
}: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  duration: number;
  playing: boolean;
  muted: boolean;
  toggle: () => void;
  toggleMute: () => void;
  clip: VideoClip | null;
}) {
  const [time, setTime] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const range = clip?.range ?? null;
  // The frame loop reads these without restarting.
  const live = useRef({ range, drag });
  live.current = { range, drag };

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v) {
        const { range: rg, drag: d } = live.current;
        // Keep a clip looping inside its stretch (not while its ends are being dragged).
        if (rg && !v.paused && (!d || d.kind === 'seek') && (v.currentTime >= rg.end || v.currentTime < rg.start - 0.25)) v.currentTime = rg.start;
        setTime((t) => (Math.abs(t - v.currentTime) > 0.01 ? v.currentTime : t));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [videoRef]);

  const timeAt = (clientX: number) => {
    const r = trackRef.current?.getBoundingClientRect();
    if (!r || !duration) return 0;
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * duration;
  };
  const jump = (t: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = t;
    setTime(t);
  };
  const moveEnd = (which: 'start' | 'end', t: number) => {
    if (!range || !clip) return;
    const next =
      which === 'start'
        ? { start: Math.max(0, Math.min(t, range.end - MIN_CLIP)), end: range.end }
        : { start: range.start, end: Math.min(duration, Math.max(t, range.start + MIN_CLIP)) };
    clip.onChange(next);
    // Show the frame at the end being dragged, like trimming in a video editor.
    jump(which === 'start' ? next.start : next.end);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const v = videoRef.current;
    if (!v || !duration || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const t = timeAt(e.clientX);
    if (clip?.editing && range) {
      const handle = (e.target as HTMLElement).closest<HTMLElement>('[data-handle]')?.dataset.handle as 'start' | 'end' | undefined;
      const which = handle ?? (Math.abs(t - range.start) <= Math.abs(t - range.end) ? 'start' : 'end');
      v.pause();
      setDrag({ kind: which });
      moveEnd(which, t);
      return;
    }
    // Scrubbing outside a looping note's clip lets the video play freely again.
    if (range && (t < range.start || t > range.end)) clip?.onClear();
    setDrag({ kind: 'seek', resume: !v.paused });
    v.pause();
    jump(t);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const t = timeAt(e.clientX);
    if (e.pointerType === 'mouse') setHover(t);
    if (!drag) return;
    if (drag.kind === 'seek') jump(t);
    else moveEnd(drag.kind, t);
  };
  const onPointerUp = () => {
    const v = videoRef.current;
    if (!drag || !v) return;
    if (drag.kind === 'seek') {
      if (drag.resume) v.play().catch(() => {});
    } else if (range) {
      // Done trimming: play the clip from its start.
      v.currentTime = range.start;
      v.play().catch(() => {});
    }
    setDrag(null);
  };

  const pct = (t: number) => `${duration ? Math.min(100, Math.max(0, (t / duration) * 100)) : 0}%`;
  const active = Boolean(drag) || hover != null;
  const btn = 'h-7 rounded-box px-1.5 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink';

  return (
    <div className="flex flex-col pt-2">
      <div
        ref={trackRef}
        role="slider"
        aria-label={clip?.editing ? 'Seek, or drag the ends of the clip' : 'Seek'}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(time)}
        aria-valuetext={clock(time)}
        tabIndex={-1}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => setHover(null)}
        className="relative -my-2 h-6 cursor-pointer touch-none select-none"
      >
        {/* Track and what's played */}
        <span
          className={`absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-full bg-black/[0.1] transition-[height] duration-150 ease-out ${active || range ? 'h-[3px]' : 'h-px'}`}
        />
        {range && (
          <span
            className={`absolute top-1/2 h-[7px] -translate-y-1/2 rounded-[2px] ${clip?.editing ? 'bg-yellow-400/45' : 'bg-black/[0.14]'}`}
            style={{ left: pct(range.start), width: `calc(${pct(range.end)} - ${pct(range.start)})` }}
          />
        )}
        <span
          className={`absolute left-0 top-1/2 -translate-y-1/2 rounded-full bg-ink/70 transition-[height] duration-150 ease-out ${active || range ? 'h-[3px]' : 'h-px'}`}
          style={{ width: pct(time) }}
        />
        {/* Playhead: shows while you point at the timeline or drag */}
        <span
          className={`pointer-events-none absolute top-1/2 h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink shadow-[0_0_0_2px_rgb(var(--bg))] transition-[opacity,transform] duration-150 ease-out ${
            active && drag?.kind !== 'start' && drag?.kind !== 'end' ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
          }`}
          style={{ left: pct(time) }}
        />
        {/* The clip's ends, while choosing it */}
        {clip?.editing &&
          range &&
          (['start', 'end'] as const).map((h) => (
            <span
              key={h}
              data-handle={h}
              aria-label={h === 'start' ? 'Clip start' : 'Clip end'}
              className={`absolute top-1/2 flex h-6 w-4 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center`}
              style={{ left: pct(range[h]) }}
            >
              <span
                className={`h-[15px] w-[5px] rounded-full bg-ink shadow-[0_0_0_1.5px_rgb(var(--bg))] transition-transform duration-150 ease-out ${
                  drag?.kind === h ? 'scale-y-[1.15]' : ''
                }`}
              />
            </span>
          ))}
        {/* The time under the pointer */}
        {hover != null && duration > 0 && (
          <span
            className="pointer-events-none absolute -top-5 -translate-x-1/2 rounded-[4px] bg-ink px-1 py-px text-[11px] tabular-nums leading-[1.3] text-off-white"
            style={{ left: pct(drag && drag.kind !== 'seek' && range ? range[drag.kind] : hover) }}
          >
            {clock(drag && drag.kind !== 'seek' && range ? range[drag.kind] : hover)}
          </span>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 pt-0.5">
        <span className="flex min-w-0 items-center gap-1.5 tabular-nums text-muted">
          <span className="shrink-0 whitespace-nowrap">
            <span className="text-ink">{clock(time)}</span> / {clock(duration)}
          </span>
          {range && (
            <>
              <span aria-hidden>·</span>
              {clip?.editing ? (
                <span className="truncate">Clip {noteWhen({ time: range.start, end: range.end })}</span>
              ) : (
                <button
                  type="button"
                  onClick={clip?.onClear}
                  className="-mx-1 flex items-center gap-1 truncate rounded-box px-1 transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink"
                  title="Stop looping"
                >
                  Looping <span className="hidden sm:inline">{noteWhen({ time: range.start, end: range.end })}</span> <span className="text-[13px] leading-none">×</span>
                </button>
              )}
            </>
          )}
        </span>
        <span className="-mr-1.5 flex shrink-0 items-center">
          <button type="button" onClick={toggle} className={btn} title="Play / pause  space">
            <Swap on={playing} a="Pause" b="Play" />
          </button>
          <button
            type="button"
            onClick={() => {
              const v = videoRef.current;
              if (!v) return;
              jump(range?.start ?? 0);
              v.play().catch(() => {});
            }}
            className={btn}
            title={range ? 'Back to the start of the clip' : 'Restart'}
          >
            Restart
          </button>
          <button type="button" onClick={toggleMute} className={btn} title="Mute / unmute  m">
            <Swap on={muted} a="Unmute" b="Mute" />
          </button>
        </span>
      </div>
    </div>
  );
}

/** A label that swaps between two words without changing width (sized to the longer one). */
function Swap({ on, a, b }: { on: boolean; a: string; b: string }) {
  return (
    <span className="grid justify-items-center">
      <span className={`[grid-area:1/1] ${on ? '' : 'invisible'}`}>{a}</span>
      <span className={`[grid-area:1/1] ${on ? 'invisible' : ''}`} aria-hidden={on}>
        {b}
      </span>
    </span>
  );
}

/** Warm the browser cache with the large stills of the items either side, so j / k feel instant. */
export function usePreloadStills(items: (LibraryItem | null | undefined)[]) {
  const key = items.map((it) => it?.id ?? '').join('|');
  useEffect(() => {
    const timer = window.setTimeout(() => {
      for (const it of items) {
        if (!it || it.video || it.kind === 'pdf') continue;
        const src = stillSrc(it, STILL_W);
        if (src) {
          const img = new Image();
          img.decoding = 'async';
          img.src = src;
        }
      }
    }, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

function Unplayable({ item }: { item: LibraryItem }) {
  return (
    <p className="text-center text-muted">
      This browser can’t play {item.fileType.toUpperCase()} video.{' '}
      {item.video && (
        <a href={item.video} download className="text-ink underline decoration-black/20 underline-offset-2 hover:decoration-black/50">
          Download it
        </a>
      )}
    </p>
  );
}

/** Sites where a link's image is the post itself (a video, a shot), not a preview of a page. */
const MEDIA_HOSTS = /(^|\.)(x\.com|twitter\.com|instagram\.com|threads\.net|threads\.com|bsky\.app|tiktok\.com|dribbble\.com|behance\.net|are\.na|cosmos\.so|pinterest\.[a-z.]+|pin\.it|vimeo\.com|youtube\.com|youtu\.be|mobbin\.com|savee\.it|layers\.to)$/i;

function isSitePreview(item: LibraryItem) {
  if (item.kind !== 'link' || !item.url || !item.thumb) return false;
  try {
    return !MEDIA_HOSTS.test(new URL(item.url).hostname.replace(/^www\./, ''));
  } catch {
    return false;
  }
}

/**
 * A website: its screenshot, sharp, with the site and a way in at the bottom left. Pointing
 * at it softens the screenshot back (blur and dim) so the way in comes forward.
 */
function SitePreview({ item, src, onError, overlay }: { item: LibraryItem; src: string; onError: () => void; overlay?: React.ReactNode }) {
  const host = hostOf(item.url);
  const [loaded, setLoaded] = useState(false);
  return (
    <Fitted aspect={item.aspect ?? 16 / 10} className="group/site">
      <a href={item.url!} target="_blank" rel="noopener noreferrer" className="absolute inset-0 block outline-none" aria-label={`Open ${host ?? 'site'}`}>
        <span
          aria-hidden
          className="absolute inset-0 transition-[filter,opacity,transform] duration-300 ease-out group-hover/site:scale-[1.04] group-hover/site:opacity-55 group-hover/site:blur-[8px] group-focus-visible/site:scale-[1.04] group-focus-visible/site:opacity-55 group-focus-visible/site:blur-[8px]"
        >
          {item.thumb && item.thumb !== src && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.thumb} alt="" className="absolute inset-0 h-full w-full object-cover" />
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt=""
            decoding="async"
            onLoad={() => setLoaded(true)}
            onError={() => (item.thumb && item.thumb !== src ? setLoaded(false) : onError())}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-150 ease-out ${loaded || !item.thumb ? 'opacity-100' : 'opacity-0'}`}
          />
        </span>
        <span className="absolute bottom-3 left-3 flex max-w-[calc(100%-24px)] flex-col gap-0.5 rounded-[8px] bg-off-white/85 px-3 py-2 shadow-[0_0_0_1px_rgba(0,0,0,0.05),0_6px_20px_-10px_rgba(0,0,0,0.3)] backdrop-blur-md">
          <span className="truncate font-content italic text-muted">{host}</span>
          <span className="flex items-center gap-1 text-ink">
            Open site
            <span aria-hidden className="inline-block transition-transform duration-200 ease-out group-hover/site:-translate-y-px group-hover/site:translate-x-px">
              ↗
            </span>
          </span>
        </span>
      </a>
      {overlay}
    </Fitted>
  );
}

/** No picture to show: a quiet card that still leads somewhere. */
function Placeholder({ item }: { item: LibraryItem }) {
  const host = hostOf(item.url);
  const body = (
    <>
      <span className="font-content italic text-muted">{host ?? formatOf(item)}</span>
      <span className="text-ink">{item.url ? 'Open site ↗' : item.file ? 'Open file ↗' : 'No preview'}</span>
    </>
  );
  const cls = `flex aspect-[16/10] w-full max-w-[720px] flex-col items-start justify-end gap-0.5 rounded-tile bg-well p-4 shadow-[0_0_0_1px_rgba(0,0,0,0.04)] transition-colors duration-150 ease-out`;
  const href = item.url ?? item.file;
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`${cls} hover:bg-off-white-dark`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Full-resolution image over everything; click or Esc to leave. */
export function Zoom({ item, onClose }: { item: LibraryItem | null; onClose: () => void }) {
  const src = item ? originalSrc(item) : null;
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [item, onClose]);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {item && src && (
        <motion.div
          key="zoom"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          onClick={onClose}
          className="fixed inset-0 z-[80] flex cursor-zoom-out items-center justify-center bg-off-white/95 p-4 backdrop-blur-sm md:p-8"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <motion.img
            src={src}
            alt={item.title}
            initial={{ scale: 0.985 }}
            animate={{ scale: 1 }}
            transition={{ duration: DURATION.standard, ease: EASE_OUT }}
            className="max-h-full max-w-full rounded-tile object-contain shadow-[0_8px_40px_rgba(0,0,0,0.12),0_0_0_1px_rgba(0,0,0,0.05)]"
          />
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
