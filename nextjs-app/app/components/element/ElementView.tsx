'use client';

/* ─────────────────────────────────────────────────────────
 * ELEMENT VIEW
 *
 * One view of a library item: media on the left, details on the right.
 *   overlay  the large card over the Library grid
 *   page     /elements/[id]
 * Built from the item the grid already has, so it opens instantly;
 * only the notes load on demand.
 * ───────────────────────────────────────────────────────── */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import type { LibraryItem } from '@/app/lib/library-types';
import { Field } from '@/app/components/library/FilingEditor';
import Menu from '@/app/components/shell/Menu';
import { useDialogs } from '@/app/components/shell/Dialog';
import { copyImageAsPng } from '@/app/lib/copy-image';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { hostOf, type RelatedGroup } from '@/app/lib/related';
import { creatorLabel, handleFromProfileUrl, sanitizeCreator, type Creator } from '@/app/lib/creator';
import { useRouter } from 'next/navigation';

export { hostOf, relatedFor, type RelatedGroup } from '@/app/lib/related';

export type ElementVariant = 'overlay' | 'page';
export type ElementPosition = { index: number; total: number; label: string | null };

export const NOTE_INPUT_ID = 'element-note-input';

// ── Helpers ────────────────────────────────────────────────

const youtubeId = (url: string | null) => url?.match(/(?:youtube\.com\/.*[?&]v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/)?.[1] ?? null;

/** The best still for a given width: a resized copy of the image, else the original file, else the grid thumb. */
function stillSrc(item: LibraryItem, width: number) {
  if (item.kind === 'gif' || item.fileType === 'svg') return item.file ?? item.image ?? item.thumb;
  if (item.image) return `${item.image}?w=${width}&fit=max&auto=format&q=90`;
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
  return widths.map((w) => `${item.image}?w=${w}&fit=max&auto=format&q=90 ${w}w`).join(', ');
}

/** Full-resolution source for the zoom view. */
function originalSrc(item: LibraryItem) {
  if (item.kind === 'gif' || item.fileType === 'svg') return item.file ?? item.image;
  return item.image ?? (item.kind === 'image' ? item.file : null) ?? item.thumb;
}

const FORMAT: Record<string, string> = { url: 'Link', youtube: 'YouTube', jpg: 'JPEG', jpeg: 'JPEG' };
const formatOf = (item: LibraryItem) => FORMAT[item.fileType] ?? (item.fileType ? item.fileType.toUpperCase() : '—');

function formatDate(iso: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

// ── View ───────────────────────────────────────────────────

export default function ElementView({
  item,
  variant,
  position,
  onPrev,
  onNext,
  onClose,
  fullPageHref,
  filing,
  related,
  onOpenRelated,
  hrefFor,
  leading,
  onDeleted,
  pin,
}: {
  item: LibraryItem;
  variant: ElementVariant;
  position?: ElementPosition | null;
  onPrev?: (() => void) | null;
  onNext?: (() => void) | null;
  onClose?: () => void;
  fullPageHref?: string;
  /** Title + Type/Collections editor (ItemFiling). */
  filing: React.ReactNode;
  related: RelatedGroup[];
  onOpenRelated?: (id: string) => void;
  /** Page variant: related items are links rather than in-place swaps. */
  hrefFor?: (id: string) => string;
  /** Extra control at the start of the toolbar (the page's sidebar button). */
  leading?: React.ReactNode;
  /** Called once the item is deleted; the parent moves on (next item, back to the grid). */
  onDeleted?: (id: string) => void;
  /** Pin to the top of the Library (the ··· menu). */
  pin?: { pinned: boolean; toggle: () => void };
}) {
  const [zoom, setZoom] = useState(false);
  const { confirm, dialog } = useDialogs();

  const remove = onDeleted
    ? async () => {
        const ok = await confirm({
          title: `Delete “${item.title}”?`,
          body: 'It leaves the library for good, along with its notes. This can’t be undone.',
          confirmLabel: 'Delete',
          destructive: true,
        });
        if (!ok) return;
        const res = await fetch(`/api/items/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          toast.error(j.error ?? 'Couldn’t delete');
          return;
        }
        toast('Deleted');
        onDeleted(item.id);
      }
    : undefined;
  useEffect(() => setZoom(false), [item.id]);

  const info = (
    <div className="flex flex-col gap-8 px-5 pb-10 pt-5">
      <div className="flex flex-col gap-2.5">
        {filing}
        <Properties item={item} />
      </div>
      {item.claudeNote && <ClaudeNote text={item.claudeNote} />}
      <Notes itemId={item.id} />
      {related.length > 0 && <Related groups={related} onOpen={onOpenRelated} hrefFor={hrefFor} cols={3} />}
    </div>
  );

  const media = (
    <motion.div
      key={item.id}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: DURATION.fast, ease: EASE_OUT }}
      className="flex h-full w-full items-center justify-center p-4 md:p-8"
    >
      <Media item={item} onZoom={() => setZoom(true)} />
    </motion.div>
  );

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-off-white text-[14px] leading-[1.4] text-ink">
      <Toolbar
        item={item}
        position={position}
        onPrev={onPrev}
        onNext={onNext}
        onClose={onClose}
        fullPageHref={fullPageHref}
        leading={leading}
        page={variant === 'page'}
        onDelete={remove}
        pin={pin}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
        <div className="relative h-[55vh] min-w-0 shrink-0 md:h-auto md:min-h-0 md:flex-1 md:shrink">{media}</div>
        <aside className="w-full shrink-0 border-t border-hairline md:min-h-0 md:w-[380px] md:overflow-y-auto md:border-l md:border-t-0">
          {info}
        </aside>
      </div>
      <Zoom item={zoom ? item : null} onClose={() => setZoom(false)} />
      {dialog}
    </div>
  );
}

// ── Toolbar ────────────────────────────────────────────────

const quiet =
  'flex h-7 min-w-7 items-center justify-center gap-1.5 rounded-box px-1.5 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink disabled:pointer-events-none disabled:opacity-35';

function Toolbar({
  item,
  position,
  onPrev,
  onNext,
  onClose,
  fullPageHref,
  leading,
  page,
  onDelete,
  pin,
}: {
  item: LibraryItem;
  position?: ElementPosition | null;
  onPrev?: (() => void) | null;
  onNext?: (() => void) | null;
  onClose?: () => void;
  fullPageHref?: string;
  leading?: React.ReactNode;
  page: boolean;
  onDelete?: () => void;
  pin?: { pinned: boolean; toggle: () => void };
}) {
  const canCopy = Boolean(item.image || item.thumb) && item.kind !== 'pdf';
  const copy = () =>
    toast.promise(copyImageAsPng(item), {
      loading: 'Copying image…',
      success: 'Image copied as PNG',
      error: (e: unknown) => (e instanceof Error ? e.message : 'Couldn’t copy image'),
    });

  return (
    <div className={`flex ${page ? 'h-14 px-4 md:px-5' : 'h-12 px-2.5'} shrink-0 items-center gap-1 border-b border-hairline`}>
      {leading}
      {(onPrev !== undefined || onNext !== undefined) && (
        <>
          <button type="button" className={quiet} onClick={onPrev ?? undefined} disabled={!onPrev} aria-label="Previous item" title="Previous  k">
            <Chevron dir="up" />
          </button>
          <button type="button" className={quiet} onClick={onNext ?? undefined} disabled={!onNext} aria-label="Next item" title="Next  j">
            <Chevron dir="down" />
          </button>
        </>
      )}
      {position && position.total > 0 && (
        <span className="ml-1 min-w-0 truncate text-muted" aria-live="polite">
          <span className="tabular-nums">
            {position.index + 1} of {position.total.toLocaleString()}
          </span>
          {position.label && <span> · {position.label}</span>}
        </span>
      )}
      <span className="flex-1" />
      {canCopy && (
        <button type="button" className={quiet} onClick={copy} title="Copy image as PNG  c" aria-label="Copy image as PNG">
          <CopyIcon />
        </button>
      )}
      {item.url && (
        <a href={item.url} target="_blank" rel="noopener noreferrer" className={quiet} title="Open source  o" aria-label="Open source">
          <ArrowOut />
        </a>
      )}
      {fullPageHref && (
        <Link href={fullPageHref} className={quiet} title="Full page  ↵" aria-label="Open full page">
          <ExpandIcon />
        </Link>
      )}
      {(onDelete || pin) && (
        <Menu
          label="More actions"
          triggerClassName={quiet}
          trigger={<MoreIcon />}
          items={[
            ...(pin ? [{ label: pin.pinned ? 'Unpin' : 'Pin to top', onSelect: pin.toggle }] : []),
            ...(onDelete ? [{ label: 'Delete…', onSelect: onDelete }] : []),
          ]}
        />
      )}
      {onClose && (
        <button type="button" className={quiet} onClick={onClose} title="Close  esc" aria-label="Close">
          <CloseIcon />
        </button>
      )}
    </div>
  );
}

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
}: {
  aspect: number;
  children: React.ReactNode;
  className?: string;
  /** A row under the box (video controls), kept to the box's width; 40px is set aside for it. */
  below?: React.ReactNode;
}) {
  const room = below ? '(100cqh - 40px)' : '100cqh';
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

function Media({ item, onZoom }: { item: LibraryItem; onZoom: () => void }) {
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
          title={item.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="absolute inset-0 h-full w-full"
        />
      </Fitted>
    );
  }

  if (item.video && !failed) {
    return <VideoPlayer key={item.video} item={item} src={item.video} onError={() => setFailed(true)} />;
  }

  if (item.kind === 'pdf' && item.file) {
    return <iframe src={item.file} title={item.title} className={`h-full w-full max-w-[960px] ${FRAME} bg-white`} />;
  }

  if (src && !failed) {
    const onError = () => {
      if (item.thumb && src !== item.thumb) setSrc(item.thumb);
      else setFailed(true);
    };
    // Known shape: show the cached grid thumbnail at once, then fade the full image in over it.
    if (item.aspect) {
      return (
        <Fitted aspect={item.aspect} className="cursor-zoom-in">
          <button ref={boxRef} type="button" onClick={onZoom} className="absolute inset-0 block h-full w-full" aria-label="Zoom image">
            {item.thumb && item.thumb !== src && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.thumb} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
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
 * Pause, Restart and Mute on the right; a hairline progress you can click to jump.
 * Click the video or press Space to play / pause, `m` to mute. Starts muted and looping.
 */
function VideoPlayer({ item, src, onError }: { item: LibraryItem; src: string; onError: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [aspect, setAspect] = useState(item.aspect ?? 16 / 9);

  const toggle = useCallback(() => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  }, []);
  const restart = () => {
    const v = ref.current;
    if (!v) return;
    v.currentTime = 0;
    setTime(0);
    v.play().catch(() => {});
  };
  const toggleMute = useCallback(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  }, []);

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

  const progress = duration ? Math.min(1, time / duration) : 0;
  const btn = 'h-7 rounded-box px-1.5 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink';

  const controls = (
    <div className="flex flex-col pt-2">
      <div
        role="slider"
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(time)}
        tabIndex={-1}
        onClick={(e) => {
          const v = ref.current;
          if (!v || !duration) return;
          const r = e.currentTarget.getBoundingClientRect();
          v.currentTime = ((e.clientX - r.left) / r.width) * duration;
          setTime(v.currentTime);
        }}
        className="group relative -my-1.5 h-4 cursor-pointer"
      >
        <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-black/[0.1] transition-[height] duration-150 ease-out group-hover:h-[3px]" />
        <span
          className="absolute left-0 top-1/2 h-px -translate-y-1/2 bg-ink/70 transition-[height] duration-150 ease-out group-hover:h-[3px]"
          style={{ width: `${progress * 100}%` }}
        />
      </div>
      <div className="flex items-center justify-between gap-3 pt-0.5">
        <span className="tabular-nums text-muted">
          <span className="text-ink">{clock(time)}</span> / {clock(duration)}
        </span>
        <span className="-mr-1.5 flex items-center">
          <button type="button" onClick={toggle} className={btn} title="Play / pause  space">
            <Swap on={playing} a="Pause" b="Play" />
          </button>
          <button type="button" onClick={restart} className={btn} title="Restart">
            Restart
          </button>
          <button type="button" onClick={toggleMute} className={btn} title="Mute / unmute  m">
            <Swap on={muted} a="Unmute" b="Mute" />
          </button>
        </span>
      </div>
    </div>
  );

  return (
    <Fitted aspect={aspect} below={controls}>
      <video
        ref={ref}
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
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onError={onError}
        className={`absolute inset-0 h-full w-full cursor-pointer object-cover transition-opacity duration-200 ease-out ${playing ? '' : 'opacity-60'}`}
      />
    </Fitted>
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
function Zoom({ item, onClose }: { item: LibraryItem | null; onClose: () => void }) {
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

// ── Details ────────────────────────────────────────────────

function Properties({ item }: { item: LibraryItem }) {
  const host = hostOf(item.url);
  return (
    <>
      {/* While the filing above is being edited, its own Source field stands in for this one. */}
      {item.url && (
        <div className="[section[data-editing]~&]:hidden">
          <Field label="Source">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex min-w-0 items-baseline gap-1 leading-6 text-ink"
              title={item.url}
            >
              <span className="truncate underline decoration-black/15 underline-offset-[3px] transition-colors duration-150 ease-out group-hover:decoration-black/45">
                {host ?? item.url}
              </span>
              <span className="text-muted transition-colors duration-150 ease-out group-hover:text-ink" aria-hidden>
                ↗
              </span>
            </a>
          </Field>
        </div>
      )}
      <CreatorField item={item} />
      <Field label="Added">
        <span className="leading-6">{formatDate(item.dateAdded)}</span>
      </Field>
      <Field label="Format">
        <span className="leading-6">{formatOf(item)}</span>
      </Field>
      {item.caption && item.caption !== item.title && (
        <Field label="Caption">
          <span className="leading-6">{item.caption}</span>
        </Field>
      )}
    </>
  );
}

/** Who made it. Filled in from the link when saved; click to correct or add one. */
function CreatorField({ item }: { item: LibraryItem }) {
  const router = useRouter();
  const { form, dialog } = useDialogs();
  const [creator, setCreator] = useState<Creator | null>(item.creator);
  useEffect(() => setCreator(item.creator), [item.creator]);

  async function edit() {
    const values = await form({
      title: creator ? 'Edit creator' : 'Add creator',
      fields: [
        { name: 'name', label: 'Name', value: creator?.name ?? '', placeholder: 'Who made it' },
        { name: 'handle', label: 'Handle', value: creator?.handle ?? '', placeholder: '@handle' },
        { name: 'url', label: 'Profile link', value: creator?.url ?? '', placeholder: 'https://…', hint: 'Leave everything empty to remove the creator.' },
      ],
    });
    if (!values) return;
    const url = values.url?.trim() || null;
    const next = sanitizeCreator({ name: values.name, handle: values.handle || (url ? handleFromProfileUrl(url) : null), url });
    const before = creator;
    setCreator(next);
    try {
      const res = await fetch(`/api/items/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ creator: next }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not save');
      router.refresh();
    } catch (e) {
      setCreator(before);
      toast.error(e instanceof Error ? e.message : 'Could not save');
    }
  }

  return (
    <>
      <Field label="Creator">
        <span className="group/creator flex min-w-0 items-baseline gap-2 leading-6">
          {creator ? (
            creator.url ? (
              <a
                href={creator.url}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-ink underline decoration-black/15 underline-offset-[3px] transition-colors duration-150 ease-out hover:decoration-black/45"
              >
                {creatorLabel(creator)}
              </a>
            ) : (
              <span className="truncate text-ink">{creatorLabel(creator)}</span>
            )
          ) : null}
          <button
            type="button"
            onClick={edit}
            className={`shrink-0 text-muted transition-[color,opacity] duration-150 ease-out hover:text-ink ${
              creator ? 'can-hover:opacity-0 focus-visible:opacity-100 group-hover/creator:opacity-100' : ''
            }`}
          >
            {creator ? 'Edit' : 'Add'}
          </button>
        </span>
      </Field>
      {dialog}
    </>
  );
}

/** What Claude wrote when the item was added; read-only, kept apart from your own notes. */
function ClaudeNote({ text }: { text: string }) {
  return (
    <section className="flex flex-col gap-2">
      <p className="text-muted">From Claude</p>
      <p className="whitespace-pre-line rounded-box bg-black/[0.03] px-2.5 py-2 leading-[1.5] text-ink">{text}</p>
    </section>
  );
}

type Note = { key: string; text: string; at: string | null };

function Notes({ itemId }: { itemId: string }) {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setNotes(null);
    setDraft('');
    setConfirmKey(null);
    fetch(`/api/items/${encodeURIComponent(itemId)}`)
      .then((r) => (r.ok ? r.json() : { notes: [] }))
      .then((j) => live && setNotes(j.notes ?? []))
      .catch(() => live && setNotes([]));
    return () => {
      live = false;
    };
  }, [itemId]);

  async function add() {
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ elementId: itemId, text }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Couldn’t save note');
      setNotes((list) => [{ key: j.comment._key, text: j.comment.text, at: j.comment.dateAdded }, ...(list ?? [])]);
      setDraft('');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Couldn’t save note');
    } finally {
      setBusy(false);
    }
  }

  async function remove(key: string) {
    const before = notes;
    setNotes((list) => list?.filter((n) => n.key !== key) ?? null);
    setConfirmKey(null);
    const res = await fetch('/api/comments', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ elementId: itemId, commentKey: key }),
    }).catch(() => null);
    if (!res?.ok) {
      setNotes(before);
      toast('Couldn’t delete note');
    }
  }

  return (
    <section className="flex flex-col gap-2">
      <p className="text-muted">Notes</p>
      <input
        id={NOTE_INPUT_ID}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') add();
          if (e.key === 'Escape') {
            setDraft('');
            (e.target as HTMLInputElement).blur();
          }
        }}
        disabled={busy}
        placeholder="Add a note…"
        spellCheck
        className="h-8 w-full rounded-[6px] border border-black/[0.08] bg-surface/50 px-2 text-ink transition-colors duration-150 ease-out placeholder:text-black/30 hover:border-black/[0.14] focus:border-black/[0.2] focus:bg-surface focus:outline-none"
      />
      <AnimatePresence initial={false}>
        {(notes ?? []).map((n) => (
          <motion.div
            key={n.key}
            layout="position"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            className="group flex flex-col gap-0.5 pt-1"
          >
            <p className="whitespace-pre-wrap font-content">{n.text}</p>
            <div className="flex items-baseline gap-3 text-muted">
              <span>{n.at ? formatDate(n.at) : ''}</span>
              {confirmKey === n.key ? (
                <span className="flex gap-2">
                  <button type="button" onClick={() => remove(n.key)} className="text-ink">
                    Delete
                  </button>
                  <button type="button" onClick={() => setConfirmKey(null)} className="hover:text-ink">
                    Keep
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmKey(n.key)}
                  className="transition-opacity duration-150 ease-out hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 can-hover:opacity-0"
                >
                  Delete…
                </button>
              )}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </section>
  );
}

function Related({
  groups,
  onOpen,
  hrefFor,
  cols,
}: {
  groups: RelatedGroup[];
  onOpen?: (id: string) => void;
  hrefFor?: (id: string) => string;
  cols: number;
}) {
  return (
    <div className="flex flex-col gap-6">
      {groups.map((g) => (
        <section key={g.key} className="flex flex-col gap-2">
          <p className="truncate text-muted">{g.label}</p>
          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {g.items.map((it) => {
              const cls =
                'group relative block aspect-square overflow-hidden rounded-tile bg-well shadow-[0_0_0_1px_rgba(0,0,0,0.05)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40';
              const img = (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={it.thumb!}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover transition-opacity duration-150 ease-out group-hover:opacity-85"
                />
              );
              return hrefFor ? (
                <Link key={it.id} href={hrefFor(it.id)} className={cls} title={it.title}>
                  {img}
                </Link>
              ) : (
                <button key={it.id} type="button" onClick={() => onOpen?.(it.id)} className={cls} title={it.title}>
                  {img}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

// ── Icons ──────────────────────────────────────────────────

function Chevron({ dir }: { dir: 'up' | 'down' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden style={{ transform: dir === 'up' ? 'rotate(180deg)' : undefined }}>
      <path d="M3.5 5.5 7 9l3.5-3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <rect x="4.5" y="4.5" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M9.5 2.5h-6a1 1 0 0 0-1 1v6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function ArrowOut() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path d="M5 3.5h5.5V9M10.5 3.5 3.5 10.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ExpandIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path d="M8.5 2.5h3v3M5.5 11.5h-3v-3M11.5 2.5 8 6M2.5 11.5 6 8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
      <circle cx="3" cy="7" r="1.1" />
      <circle cx="7" cy="7" r="1.1" />
      <circle cx="11" cy="7" r="1.1" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}
