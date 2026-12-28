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
import { AnimatePresence, motion, Reorder } from 'motion/react';
import { toast } from '@/app/components/shell/toast';
import type { LibraryItem } from '@/app/lib/library-types';
import { Field } from '@/app/components/library/FilingEditor';
import Menu from '@/app/components/shell/Menu';
import { useDialogs } from '@/app/components/shell/Dialog';
import { copyImageAsPng } from '@/app/lib/copy-image';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { hostOf, type RelatedGroup } from '@/app/lib/related';
import { creatorLabel, handleFromProfileUrl, sanitizeCreator, type Creator } from '@/app/lib/creator';
import { useRouter } from 'next/navigation';
import { AnnotationLayer, NotesPanel, useAnnotate, type VideoClip } from './Annotations';
import { LeapIcon } from '@/app/components/mobbin/MobbinThread';
import ShareDialog from './ShareDialog';
import { MIN_CLIP, noteWhen } from '@/app/lib/notes';

export { hostOf, relatedFor, type RelatedGroup } from '@/app/lib/related';

export type ElementVariant = 'overlay' | 'page';
export type ElementPosition = { index: number; total: number; label: string | null };

export const NOTE_INPUT_ID = 'element-note-input';
/** The toolbar's Go further button, so `f` can press it from the page's key handler. */
export const GO_FURTHER_ID = 'element-go-further';

// ── Helpers ────────────────────────────────────────────────

const youtubeId = (url: string | null) => url?.match(/(?:youtube\.com\/.*[?&]v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/)?.[1] ?? null;

/** The best still for a given width: a resized copy of the image, else the original file, else the grid thumb. */
function stillSrc(item: LibraryItem, width: number) {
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
  labels,
  onFindColor,
  stack,
}: {
  item: LibraryItem;
  /** The other items saved from the same source (a post's other images), this one included. */
  stack?: { items: LibraryItem[]; onOpen?: (id: string) => void; onArrange?: (ids: string[]) => void } | null;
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
  /** The item's Type and Collection names, for notes copied as prompts. */
  labels?: { type: string | null; collections: string[] };
  /** A note's color was clicked: show items in that color. Defaults to the Library search. */
  onFindColor?: (hex: string) => void;
}) {
  const [zoom, setZoom] = useState(false);
  const [sharing, setSharing] = useState(false);
  const annotate = useAnnotate(item);
  const router = useRouter();
  const findColor = onFindColor ?? ((hex: string) => router.push(`/?q=${encodeURIComponent(`color:${hex}`)}`));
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
  // What the menu says straight after a change, until the page's own data catches up.
  const [signIn, setSignIn] = useState(item.onSignIn);
  useEffect(() => setSignIn(item.onSignIn), [item.id, item.onSignIn]);
  const toggleSignIn = async () => {
    const show = !signIn;
    if (show) {
      const ok = await confirm({
        title: 'Show it on the sign-in page?',
        body: 'Anyone who opens the sign-in page will see its picture (or the video, playing silently), without its title, notes or source.',
        confirmLabel: 'Show it',
      });
      if (!ok) return;
    }
    const res = await fetch('/api/signin-designs', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, show }),
    }).catch(() => null);
    if (!res?.ok) {
      const j = await res?.json().catch(() => ({}));
      toast.error(j?.error ?? 'Couldn’t change the sign-in page');
      return;
    }
    setSignIn(show);
    router.refresh();
    toast.success(show ? 'On the sign-in page' : 'Off the sign-in page', {
      action: { label: 'Arrange', onClick: () => router.push('/signin/arrange') },
    });
  };

  useEffect(() => {
    setZoom(false);
    setSharing(false);
  }, [item.id]);

  const info = (
    <div className="flex flex-col gap-8 px-5 pb-10 pt-5">
      <div className="flex flex-col gap-2.5">
        {filing}
        <Properties item={item} />
      </div>
      {item.claudeNote && <ClaudeNote text={item.claudeNote} />}
      <NotesPanel
        a={annotate}
        inputId={NOTE_INPUT_ID}
        context={{
          id: item.id,
          title: item.title,
          type: labels?.type ?? null,
          collections: labels?.collections ?? [],
          source: item.url,
          isVideo: Boolean(item.video),
        }}
        onFindColor={findColor}
        confirm={confirm}
      />
      {related.length > 0 && <Related groups={related} onOpen={onOpenRelated} hrefFor={hrefFor} cols={3} />}
    </div>
  );

  const media = (
    <motion.div
      key={item.id}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: DURATION.fast, ease: EASE_OUT }}
      className={`flex h-full w-full items-center justify-center p-4 md:p-8 ${stack && stack.items.length > 1 ? 'pb-20 md:pb-24' : ''}`}
    >
      <Media
        item={item}
        onZoom={() => setZoom(true)}
        overlay={annotate.canAnnotate ? <AnnotationLayer a={annotate} /> : null}
        mediaRef={annotate.setMediaEl}
        annotating={Boolean(annotate.tool)}
        clip={annotate.clip}
      />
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
        onShare={() => setSharing(true)}
        signIn={item.image ? { shown: signIn, toggle: toggleSignIn } : undefined}
        // It starts from a picture, so an item without one needs an area marked first.
        onFurther={item.image || annotate.draft.region ? annotate.goFurther : undefined}
        marked={Boolean(annotate.draft.region)}
        pin={pin}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
        <div className="relative h-[55vh] min-w-0 shrink-0 md:h-auto md:min-h-0 md:flex-1 md:shrink">
          {media}
          {stack && stack.items.length > 1 && <StackStrip items={stack.items} currentId={item.id} onOpen={stack.onOpen} onArrange={stack.onArrange} hrefFor={hrefFor} />}
        </div>
        <aside className="w-full shrink-0 border-t border-hairline md:min-h-0 md:w-[380px] md:overflow-y-auto md:border-l md:border-t-0">
          {info}
        </aside>
      </div>
      <Zoom item={zoom ? item : null} onClose={() => setZoom(false)} />
      <ShareDialog item={{ kind: 'item', id: item.id, title: item.title }} open={sharing} onClose={() => setSharing(false)} />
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
  onShare,
  signIn,
  onFurther,
  marked,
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
  /** Make a one-time link to this item. */
  onShare?: () => void;
  /** Show its picture on the public sign-in page, or take it off. */
  signIn?: { shown: boolean; toggle: () => void };
  /** Open the research composer with this item, or the area marked on it. */
  onFurther?: () => void;
  marked?: boolean;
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
      {onFurther && (
        <button
          id={GO_FURTHER_ID}
          type="button"
          className={quiet}
          onClick={onFurther}
          title={`Go further from this ${marked ? 'area' : 'item'}  f`}
          aria-label={`Go further from this ${marked ? 'area' : 'item'}`}
        >
          <LeapIcon size={14} />
        </button>
      )}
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
      {(onDelete || pin || onShare) && (
        <Menu
          label="More actions"
          triggerClassName={quiet}
          trigger={<MoreIcon />}
          items={[
            ...(pin ? [{ label: pin.pinned ? 'Unpin' : 'Pin to top', onSelect: pin.toggle }] : []),
            ...(onShare ? [{ label: 'Share…', onSelect: onShare }] : []),
            ...(signIn ? [{ label: signIn.shown ? 'Take off sign-in page' : 'Show on sign-in page…', onSelect: signIn.toggle }] : []),
            ...(onDelete ? [{ kind: 'divider' as const }, { label: 'Delete…', onSelect: onDelete }] : []),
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

function Media({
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
          <span>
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
                  Looping {noteWhen({ time: range.start, end: range.end })} <span className="text-[13px] leading-none">×</span>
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

/**
 * The items saved from this one's source, in the stack's order. Drag a thumbnail to
 * rearrange them; the first is the cover the grid shows.
 */
function StackStrip({
  items,
  currentId,
  onOpen,
  hrefFor,
  onArrange,
}: {
  items: LibraryItem[];
  currentId: string;
  onOpen?: (id: string) => void;
  hrefFor?: (id: string) => string;
  /** Save a new order (every id, cover first). Without it the strip only navigates. */
  onArrange?: (ids: string[]) => void;
}) {
  const given = items.map((it) => it.id).join(' ');
  const [order, setOrder] = useState(() => items.map((it) => it.id));
  useEffect(() => setOrder(given.split(' ')), [given]);
  const byId = new Map(items.map((it) => [it.id, it]));
  const dragged = useRef(false);
  const orderRef = useRef(order);
  orderRef.current = order;

  const commit = (next: string[]) => {
    if (next.join(' ') !== given) onArrange?.(next);
  };
  const at = order.indexOf(currentId);

  return (
    <nav aria-label="From the same source" className="absolute inset-x-0 bottom-3 flex flex-col items-center gap-1.5 px-4 md:bottom-5">
      <Reorder.Group
        as="div"
        axis="x"
        values={order}
        onReorder={setOrder}
        className="flex max-w-full gap-1.5 overflow-x-auto p-0.5"
      >
        {order.map((id, i) => {
          const it = byId.get(id);
          if (!it) return null;
          const on = id === currentId;
          const cls = `relative block h-11 w-11 overflow-hidden rounded-[6px] bg-well outline-none transition-[opacity,box-shadow] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ink/40 ${
            on ? 'shadow-[0_0_0_1.5px_rgb(var(--ink))]' : 'opacity-60 shadow-[0_0_0_1px_rgba(0,0,0,0.06)] hover:opacity-100'
          } ${onArrange ? 'cursor-grab active:cursor-grabbing' : ''}`;
          const inner = it.thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={it.thumb} alt="" loading="lazy" draggable={false} className="pointer-events-none h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-[11px] text-muted">{i + 1}</span>
          );
          const label = `${i + 1} of ${order.length}${i === 0 ? ' (cover)' : ''}: ${it.title}`;
          // A drag that ends over a thumbnail isn't a click on it.
          const guard = (e: React.MouseEvent) => {
            if (dragged.current) {
              e.preventDefault();
              dragged.current = false;
              return true;
            }
            return false;
          };
          return (
            <Reorder.Item
              key={id}
              value={id}
              as="div"
              drag={onArrange ? 'x' : false}
              dragListener={Boolean(onArrange)}
              onDragStart={() => {
                dragged.current = true;
              }}
              onDragEnd={() => {
                commit(orderRef.current);
                // Let the click that follows the drop see the flag, then clear it.
                window.setTimeout(() => (dragged.current = false), 0);
              }}
              className="shrink-0"
              whileDrag={{ scale: 1.08, zIndex: 1 }}
            >
              {hrefFor ? (
                <Link
                  href={hrefFor(id)}
                  draggable={false}
                  onClick={(e) => guard(e)}
                  className={cls}
                  aria-label={label}
                  aria-current={on ? 'true' : undefined}
                  title={label}
                >
                  {inner}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={(e) => !guard(e) && onOpen?.(id)}
                  className={cls}
                  aria-label={label}
                  aria-current={on ? 'true' : undefined}
                  title={label}
                >
                  {inner}
                </button>
              )}
            </Reorder.Item>
          );
        })}
      </Reorder.Group>
      <p className="flex items-baseline gap-2 tabular-nums text-muted">
        <span title={onArrange ? 'Drag to rearrange. The first is the cover.' : undefined}>
          {at + 1} of {order.length} from this source
        </span>
        {onArrange && at > 0 && (
          <button
            type="button"
            onClick={() => commit([currentId, ...order.filter((x) => x !== currentId)])}
            className="text-muted underline decoration-black/20 underline-offset-2 transition-colors duration-150 ease-out hover:text-ink"
          >
            Make cover
          </button>
        )}
      </p>
    </nav>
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
