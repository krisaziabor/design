'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from '@/app/components/shell/toast';
import Menu from '@/app/components/shell/Menu';
import { LeapIcon } from '@/app/components/mobbin/MobbinThread';
import { addToResearch, itemChip } from '@/app/components/research/store';
import type { LibraryItem } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { isLight, paletteFromPixels, rgbToHex } from '@/app/lib/color';
import { clock, MAX_NOTE_COLORS, MIN_CLIP, noteMarkdown, noteWhen, type Note, type NoteItemContext, type NoteRegion } from '@/app/lib/notes';

/**
 * Notes that point at things: mark an area of the image (or of a paused video frame), pick
 * colors from it, choose a clip of a video, write about it, or any mix. Each note can be copied as a prompt, start a
 * Research brief, or (from its colors) find other items in that color. Research can also start
 * from what's marked without saving it, or from the whole item.
 */

export type Tool = 'area' | 'color' | null;
/** `time` is the frame a note was left at, or where its clip starts when `end` is set. */
type Draft = { region: NoteRegion | null; time: number | null; end: number | null; colors: string[]; snapshot: string | null; areaColors: string[] };
const EMPTY: Draft = { region: null, time: null, end: null, colors: [], snapshot: null, areaColors: [] };

/** A stretch of a video, in seconds. */
export type ClipRange = { start: number; end: number };
/** What the video's timeline shows: the clip being chosen (with handles) or a note's clip looping. */
export type VideoClip = {
  range: ClipRange | null;
  /** The range is the draft's, so its ends can be dragged. */
  editing: boolean;
  onChange: (r: ClipRange) => void;
  /** Drop the draft's clip, or stop looping a note's. */
  onClear: () => void;
};
const round2 = (n: number) => Math.round(n * 100) / 100;
type MediaEl = HTMLImageElement | HTMLVideoElement;

const isVideo = (el: MediaEl | null): el is HTMLVideoElement => el instanceof HTMLVideoElement;
const sizeOf = (el: MediaEl) => (isVideo(el) ? [el.videoWidth, el.videoHeight] : [el.naturalWidth, el.naturalHeight]);

/** Everything the media layer and the notes panel share for one item. */
export function useAnnotate(item: LibraryItem) {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [tool, setToolState] = useState<Tool>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  /** A saved note's clip, playing on a loop. */
  const [loop, setLoop] = useState<ClipRange | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  /** What's typed in the notes composer (kept there; read here when Research starts from it). */
  const words = useRef('');
  /** Set once what was marked has gone into a brief, so the composer can let go of its words. */
  const [sent, setSent] = useState<{ text: string } | null>(null);
  const mediaEl = useRef<MediaEl | null>(null);
  const canvas = useRef<{ key: string; ctx: CanvasRenderingContext2D; w: number; h: number } | null>(null);

  const canAnnotate = Boolean(item.video || (item.aspect && (item.image || item.thumb) && item.kind !== 'gif' && item.fileType !== 'svg'));

  useEffect(() => {
    let live = true;
    setNotes(null);
    setLoop(null);
    setToolState(null);
    setDraft(EMPTY);
    setFocusKey(null);
    canvas.current = null;
    fetch(`/api/items/${encodeURIComponent(item.id)}`)
      .then((r) => (r.ok ? r.json() : { notes: [] }))
      .then((j) => live && setNotes(j.notes ?? []))
      .catch(() => live && setNotes([]));
    return () => {
      live = false;
    };
  }, [item.id]);

  const setMediaEl = useCallback((el: MediaEl | null) => {
    mediaEl.current = el;
  }, []);

  /** The media drawn into a canvas, for reading colors; redrawn when the source or frame changes. */
  const getCanvas = useCallback(() => {
    const el = mediaEl.current;
    if (!el) return null;
    // Drawing the whole image into a fixed size is unaffected by srcset, unlike cropping.
    const [nw, nh] = sizeOf(el);
    if (!nw || !nh) return null;
    const key = isVideo(el) ? `${el.currentSrc}@${el.currentTime}` : el.currentSrc;
    if (canvas.current?.key === key) return canvas.current;
    const scale = Math.min(1, 1600 / nw);
    const w = Math.max(1, Math.round(nw * scale));
    const h = Math.max(1, Math.round(nh * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    try {
      ctx.drawImage(el, 0, 0, w, h);
      ctx.getImageData(0, 0, 1, 1);
    } catch {
      return null;
    }
    canvas.current = { key, ctx, w, h };
    return canvas.current;
  }, []);

  const sample = useCallback(
    (x: number, y: number) => {
      const c = getCanvas();
      if (!c) return null;
      const px = Math.min(c.w - 2, Math.max(1, Math.round(x * c.w)));
      const py = Math.min(c.h - 2, Math.max(1, Math.round(y * c.h)));
      const d = c.ctx.getImageData(px - 1, py - 1, 3, 3).data;
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) {
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
      }
      return rgbToHex([r / 9, g / 9, b / 9]);
    },
    [getCanvas],
  );

  const areaPalette = useCallback(
    (r: NoteRegion) => {
      const c = getCanvas();
      if (!c) return [];
      const w = Math.max(1, Math.round(r.w * c.w));
      const h = Math.max(1, Math.round(r.h * c.h));
      return paletteFromPixels(c.ctx.getImageData(Math.round(r.x * c.w), Math.round(r.y * c.h), w, h).data, 5);
    },
    [getCanvas],
  );

  /**
   * The marked area (up to 1200px wide and 2400px tall), as a JPEG data URL. Images are re-read from the
   * file the page loaded: with srcset, Chrome crops in the bitmap's own pixels rather than
   * the size it reports, so cropping the <img> itself lands in the wrong place.
   */
  const snapshotOf = useCallback(async (r: NoteRegion) => {
    const shown = mediaEl.current;
    if (!shown) return null;
    let el: MediaEl = shown;
    if (!isVideo(shown)) {
      const img = new Image();
      img.src = shown.currentSrc || shown.src;
      await img.decode().catch(() => {});
      el = img;
    }
    const [nw, nh] = sizeOf(el);
    if (!nw || !nh) return null;
    const sw = r.w * nw;
    const sh = r.h * nh;
    const scale = Math.min(1, 1200 / sw, 2400 / sh);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sw * scale));
    c.height = Math.max(1, Math.round(sh * scale));
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    try {
      ctx.drawImage(el, r.x * nw, r.y * nh, sw, sh, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.88);
    } catch {
      return null;
    }
  }, []);

  const videoTime = () => (isVideo(mediaEl.current) ? Math.round(mediaEl.current.currentTime * 100) / 100 : null);

  const setTool = useCallback((t: Tool) => {
    const el = mediaEl.current;
    // Annotating a video works on a still frame.
    if (t && isVideo(el) && !el.paused) el.pause();
    // On a phone the media is usually scrolled away by the time you reach the notes.
    if (t && el) {
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    setToolState(t);
  }, []);

  const setRegion = useCallback(
    (r: NoteRegion) => {
      // With a clip chosen, the note keeps the clip's start rather than the marked frame.
      setDraft((d) => ({ ...d, region: r, time: d.end != null ? d.time : (videoTime() ?? d.time), snapshot: null, areaColors: areaPalette(r) }));
      setToolState(null);
      snapshotOf(r).then((snapshot) => setDraft((d) => (d.region === r ? { ...d, snapshot } : d)));
    },
    [snapshotOf, areaPalette],
  );

  const addColor = useCallback((hex: string) => {
    setDraft((d) =>
      d.colors.includes(hex) || d.colors.length >= MAX_NOTE_COLORS ? d : { ...d, colors: [...d.colors, hex], time: d.time ?? videoTime() },
    );
  }, []);

  const seek = useCallback((t: number | null) => {
    const el = mediaEl.current;
    if (t == null || !isVideo(el)) return;
    setLoop(null);
    el.pause();
    el.currentTime = t;
  }, []);

  /** Start choosing a clip: three seconds from where the video is, played on a loop. */
  const startClip = useCallback(() => {
    const el = mediaEl.current;
    if (!isVideo(el) || !Number.isFinite(el.duration) || el.duration < MIN_CLIP) return;
    const len = Math.min(3, el.duration);
    const start = Math.max(0, Math.min(el.currentTime, el.duration - len));
    setLoop(null);
    setToolState(null);
    setDraft((d) => ({ ...d, time: round2(start), end: round2(start + len) }));
    el.currentTime = start;
    el.play().catch(() => {});
  }, []);

  const clearClip = useCallback(() => {
    setDraft((d) => ({ ...d, end: null, time: d.region || d.colors.length ? d.time : null }));
  }, []);

  /** A note's moment: jump to its frame, or play its clip on a loop (again to stop). */
  const playNote = useCallback(
    (n: Pick<Note, 'time' | 'end'>) => {
      const el = mediaEl.current;
      if (n.time == null || !isVideo(el)) return;
      if (n.end == null) return seek(n.time);
      if (loop && loop.start === n.time && loop.end === n.end) {
        setLoop(null);
        return;
      }
      setLoop({ start: n.time, end: n.end });
      el.currentTime = n.time;
      el.play().catch(() => {});
    },
    [loop, seek],
  );

  /**
   * Go further from what's marked and typed, or from the whole item when there's nothing.
   * It only opens the small composer; once sent, the mark is cleared if it hasn't changed since.
   */
  const goFurther = useCallback(async () => {
    const { region, colors, end } = draft;
    const text = words.current.trim();
    if (!text && !region && !colors.length && end == null) return addToResearch(itemChip(item), true);
    const snapshot = region ? (draft.snapshot ?? (await snapshotOf(region))) : null;
    const time = draft.time;
    addToResearch(
      {
        kind: 'mark',
        itemId: item.id,
        key: `mark:${JSON.stringify([region, time, end])}`,
        mark: { text, region, time, end, colors, snapshot },
        title: item.title,
        text,
        thumb: snapshot ?? item.thumb,
        colors,
        time,
        end,
        region: Boolean(region),
        onSent: () => {
          setDraft((d) => (d.region === region && d.colors === colors && d.end === end ? EMPTY : d));
          setSent({ text });
        },
      },
      true,
    );
  }, [draft, item, snapshotOf]);

  const draftClip = useMemo(() => (draft.time != null && draft.end != null ? { start: draft.time, end: draft.end } : null), [draft.time, draft.end]);
  const clip = useMemo<VideoClip | null>(
    () =>
      item.video
        ? {
            range: draftClip ?? loop,
            editing: Boolean(draftClip),
            onChange: (r) => setDraft((d) => ({ ...d, time: round2(r.start), end: round2(r.end) })),
            onClear: draftClip ? clearClip : () => setLoop(null),
          }
        : null,
    [item.video, draftClip, loop, clearClip],
  );

  return {
    item,
    notes,
    setNotes,
    tool,
    setTool,
    draft,
    setDraft,
    clearDraft: () => setDraft(EMPTY),
    focusKey,
    setFocusKey,
    canAnnotate,
    setMediaEl,
    sample,
    setRegion,
    addColor,
    seek,
    startClip,
    clearClip,
    playNote,
    loop,
    clip,
    words,
    sent,
    goFurther,
  };
}

export type Annotate = ReturnType<typeof useAnnotate>;

// ── Layer over the media ─────────────────────────────────────

const box = (r: NoteRegion): React.CSSProperties => ({
  left: `${r.x * 100}%`,
  top: `${r.y * 100}%`,
  width: `${r.w * 100}%`,
  height: `${r.h * 100}%`,
});

/** Under the marked area, lined up with its nearer side; inside its bottom edge when there's no room below. */
const furtherSpot = (r: NoteRegion): React.CSSProperties => ({
  ...(r.x + r.w / 2 > 0.5 ? { right: `${(1 - r.x - r.w) * 100}%` } : { left: `${r.x * 100}%` }),
  ...(r.y + r.h > 0.88 ? { bottom: `calc(${(1 - r.y - r.h) * 100}% + 8px)` } : { top: `calc(${(r.y + r.h) * 100}% + 8px)` }),
});

/**
 * Sits exactly over the image or video. Draws marked areas (the one being written, the
 * note you're pointing at, and all of them while a tool is on), and takes the drag or tap
 * for the active tool.
 */
export function AnnotationLayer({ a }: { a: Annotate }) {
  const { tool, notes, draft, focusKey } = a;
  const ref = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [live, setLive] = useState<NoteRegion | null>(null);
  const [loupe, setLoupe] = useState<{ x: number; y: number; hex: string | null } | null>(null);
  const raf = useRef(0);

  // Esc leaves the tool before it closes the item.
  useEffect(() => {
    if (!tool) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      a.setTool(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [tool, a]);

  useEffect(() => {
    if (!tool) {
      setLive(null);
      setLoupe(null);
    }
  }, [tool]);

  const point = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };

  const ordered = useMemo(() => [...(notes ?? [])].reverse(), [notes]);
  const regions = ordered.map((n, i) => ({ n, i: i + 1 })).filter(({ n }) => n.region);

  return (
    <div
      ref={ref}
      className={`group/annot absolute inset-0 ${tool ? 'touch-none' : 'pointer-events-none'} ${tool === 'area' ? 'cursor-crosshair' : tool === 'color' ? 'cursor-cell' : ''}`}
      onPointerDown={(e) => {
        if (tool !== 'area') return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = point(e);
        setLive({ ...start.current, w: 0, h: 0 });
      }}
      onPointerMove={(e) => {
        const p = point(e);
        if (tool === 'area' && start.current) {
          const s = start.current;
          setLive({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
        } else if (tool === 'color' && e.pointerType !== 'touch') {
          cancelAnimationFrame(raf.current);
          raf.current = requestAnimationFrame(() => setLoupe({ ...p, hex: a.sample(p.x, p.y) }));
        }
      }}
      onPointerUp={(e) => {
        if (tool === 'area' && start.current) {
          start.current = null;
          const r = live;
          setLive(null);
          if (r && r.w > 0.01 && r.h > 0.01) a.setRegion(r);
        } else if (tool === 'color') {
          const p = point(e);
          const hex = a.sample(p.x, p.y);
          if (hex) a.addColor(hex);
          else toast('Can’t read colors from this one yet. Let it finish loading.');
        }
      }}
      onPointerLeave={() => setLoupe(null)}
    >
      {regions.map(({ n, i }) => {
        const on = tool !== null || focusKey === n.key;
        return (
          <React.Fragment key={n.key}>
            <span
              className={`pointer-events-none absolute rounded-[4px] transition-opacity duration-150 ease-out ${on ? 'opacity-100' : 'opacity-0'} ${
                focusKey === n.key ? 'bg-white/10 shadow-[0_0_0_1.5px_white,0_0_0_2.5px_rgba(0,0,0,0.45)]' : 'shadow-[0_0_0_1px_rgba(255,255,255,0.8),0_0_0_2px_rgba(0,0,0,0.3)]'
              }`}
              style={box(n.region!)}
            />
            <button
              type="button"
              onMouseEnter={() => a.setFocusKey(n.key)}
              onMouseLeave={() => a.setFocusKey(null)}
              onClick={(e) => {
                e.stopPropagation();
                a.setFocusKey(n.key);
                a.playNote(n);
                document.getElementById(`note-${n.key}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
              }}
              className={`pointer-events-auto absolute flex h-5 min-w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white px-1 text-[11px] tabular-nums text-[#3f3f3f] shadow-[0_0_0_1px_rgba(0,0,0,0.12),0_2px_6px_rgba(0,0,0,0.2)] transition-opacity duration-150 ease-out ${
                on ? 'opacity-100' : 'opacity-0 group-hover/media:opacity-100 touch:opacity-100'
              }`}
              style={{ left: `${n.region!.x * 100}%`, top: `${n.region!.y * 100}%` }}
              aria-label={`Note ${i}`}
            >
              {i}
            </button>
          </React.Fragment>
        );
      })}
      {(live ?? draft.region) && (
        <span
          className="pointer-events-none absolute rounded-[4px] bg-white/10 shadow-[0_0_0_1.5px_white,0_0_0_2.5px_rgba(0,0,0,0.45)]"
          style={box((live ?? draft.region)!)}
        />
      )}
      {/* The quickest way from an area to references: no note, no trip to the panel. */}
      {draft.region && !live && !tool && (
        <button
          type="button"
          onClick={(e) => {
            // The media underneath zooms, plays or opens a site when clicked.
            e.preventDefault();
            e.stopPropagation();
            a.goFurther();
          }}
          title="Go further from this area  f"
          className="pointer-events-auto absolute flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-2.5 text-[13px] text-[#3f3f3f] shadow-[0_0_0_1px_rgba(0,0,0,0.1),0_4px_12px_rgba(0,0,0,0.18)] transition-colors duration-150 ease-out hover:text-black"
          style={furtherSpot(draft.region)}
        >
          <LeapIcon />
          Go further
        </button>
      )}
      {tool === 'color' && loupe?.hex && (
        <span
          className="pointer-events-none absolute flex -translate-y-[calc(100%+14px)] items-center gap-1.5 rounded-full bg-white py-1 pl-1 pr-2 text-[12px] tabular-nums text-[#3f3f3f] shadow-[0_0_0_1px_rgba(0,0,0,0.1),0_4px_12px_rgba(0,0,0,0.18)]"
          style={{ left: `${loupe.x * 100}%`, top: `${loupe.y * 100}%` }}
        >
          <span className="h-4 w-4 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)]" style={{ background: loupe.hex }} />
          {loupe.hex}
        </span>
      )}
    </div>
  );
}

// ── Notes panel ──────────────────────────────────────────────

function AutoTextarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${Math.min(200, el.scrollHeight)}px`;
  }, [props.value]);
  return <textarea ref={ref} rows={1} {...props} />;
}

export function Swatch({ hex, onClick, onRemove, title }: { hex: string; onClick?: () => void; onRemove?: () => void; title?: string }) {
  const light = isLight(hex);
  return (
    <span className="group/sw relative inline-flex">
      <button
        type="button"
        onClick={onClick}
        title={title ?? hex}
        className="flex h-6 items-center gap-1.5 rounded-full border border-black/[0.08] bg-surface/60 py-0.5 pl-0.5 pr-2 tabular-nums text-muted transition-colors duration-150 ease-out hover:border-black/[0.16] hover:text-ink"
      >
        <span className={`h-[18px] w-[18px] rounded-full ${light ? 'shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)]' : ''}`} style={{ background: hex }} />
        <span className="text-[12px]">{hex}</span>
      </button>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${hex}`}
          className="-ml-1 flex h-6 w-5 items-center justify-center text-muted transition-colors duration-150 ease-out hover:text-ink"
        >
          ×
        </button>
      )}
    </span>
  );
}

/** Where notes will be while they load: as many rows as the item has notes (up to three). */
function NotesSkeleton({ count }: { count: number }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      // Only shows if loading takes a moment; quick loads never flash it.
      transition={{ duration: DURATION.fast, ease: EASE_OUT, delay: 0.15 }}
      className="flex flex-col"
      role="status"
      aria-label="Loading notes"
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col gap-2 py-2.5" aria-hidden>
          <span className="h-3 w-[85%] animate-pulse rounded-full bg-black/[0.06]" style={{ animationDelay: `${i * 120}ms` }} />
          {i === 0 && <span className="h-3 w-[55%] animate-pulse rounded-full bg-black/[0.06]" style={{ animationDelay: '60ms' }} />}
          <span className="h-2.5 w-14 animate-pulse rounded-full bg-black/[0.04]" style={{ animationDelay: `${i * 120 + 60}ms` }} />
        </div>
      ))}
    </motion.div>
  );
}

function ClipIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
      <path d="M1.5 7h11" strokeLinecap="round" />
      <rect x="4" y="3.5" width="6" height="7" rx="1.2" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden>
      <path d="M2.5 1.6v6.8a.4.4 0 0 0 .6.35l5.6-3.4a.4.4 0 0 0 0-.7L3.1 1.25a.4.4 0 0 0-.6.35Z" />
    </svg>
  );
}

function LoopIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 5.5V5a2 2 0 0 1 2-2h6M8.5 1.5 10 3 8.5 4.5M10 6.5V7a2 2 0 0 1-2 2H2M3.5 10.5 2 9l1.5-1.5" />
    </svg>
  );
}

function ToolButton({ active, onClick, children, title }: { active: boolean; onClick: () => void; children: React.ReactNode; title: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={title}
      className={`flex h-7 items-center gap-1.5 whitespace-nowrap rounded-box px-1.5 transition-colors duration-150 ease-out ${
        active ? 'bg-ink text-off-white' : 'text-muted hover:bg-black/[0.04] hover:text-ink'
      }`}
    >
      {children}
    </button>
  );
}

const AreaIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
    <rect x="2" y="2" width="10" height="10" rx="2" stroke="currentColor" strokeDasharray="2.2 1.8" />
  </svg>
);
const DropIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
    <path d="M7 1.8c2 2.6 3.6 4.6 3.6 6.4A3.6 3.6 0 0 1 3.4 8.2C3.4 6.4 5 4.4 7 1.8Z" stroke="currentColor" strokeLinejoin="round" />
  </svg>
);

function formatShort(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * The Notes section: a composer that takes text, a marked area and colors, then the notes,
 * newest first, each numbered to match its marker on the media.
 */
export function NotesPanel({
  a,
  inputId,
  context,
  onFindColor,
  confirm,
}: {
  a: Annotate;
  inputId: string;
  context: NoteItemContext;
  onFindColor: (hex: string) => void;
  confirm: (o: { title: string; body?: string; confirmLabel?: string; destructive?: boolean }) => Promise<boolean>;
}) {
  const { notes, draft, tool, item } = a;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setText(''), [item.id]);
  useEffect(() => {
    a.words.current = text;
  }, [a.words, text]);
  // Its words went into a brief: clear them, unless you've written more since.
  useEffect(() => {
    if (a.sent) setText((t) => (t.trim() === a.sent!.text ? '' : t));
  }, [a.sent]);

  const hasDraft = Boolean(text.trim() || draft.region || draft.colors.length || draft.end != null);
  const numberOf = useMemo(() => {
    const m = new Map<string, number>();
    [...(notes ?? [])].reverse().forEach((n, i) => m.set(n.key, i + 1));
    return m;
  }, [notes]);

  async function save() {
    if (!hasDraft || busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          elementId: item.id,
          text: text.trim(),
          region: draft.region,
          time: draft.time,
          end: draft.end,
          colors: draft.colors,
          snapshot: draft.region ? draft.snapshot : null,
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Couldn’t save note');
      a.setNotes((list) => [j.note as Note, ...(list ?? [])]);
      setText('');
      a.clearDraft();
      a.setTool(null);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Couldn’t save note');
    } finally {
      setBusy(false);
    }
  }

  async function remove(n: Note) {
    const ok = await confirm({ title: 'Delete this note?', body: n.text.slice(0, 160) || undefined, confirmLabel: 'Delete', destructive: true });
    if (!ok) return;
    const before = notes;
    a.setNotes((list) => list?.filter((x) => x.key !== n.key) ?? null);
    const res = await fetch('/api/comments', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ elementId: item.id, commentKey: n.key }),
    }).catch(() => null);
    if (!res?.ok) {
      a.setNotes(before);
      toast('Couldn’t delete note');
    }
  }

  async function copy(list: Note[]) {
    try {
      await navigator.clipboard.writeText(list.map((n) => noteMarkdown(n, context, window.location.origin)).join('\n\n---\n\n'));
      toast.success(list.length === 1 ? 'Note copied as a prompt' : `${list.length} notes copied`);
    } catch {
      toast.error('Couldn’t copy');
    }
  }

  // Opens the peek composer bottom right; nothing is sent until you press Send there.
  function research(n: Note) {
    addToResearch({
      kind: 'note',
      itemId: item.id,
      key: n.key,
      title: context.title,
      text: n.text,
      thumb: n.snapshot ? `${n.snapshot}?w=96&auto=format` : item.thumb,
      colors: n.colors,
      time: n.time,
      end: n.end,
      region: Boolean(n.region),
    });
  }

  const placeholder = draft.region
    ? 'What about this area?'
    : draft.colors.length
      ? 'What about these colors?'
      : draft.end != null
        ? 'What about this clip?'
        : 'Add a note…';
  const isLooping = (n: Note) => Boolean(a.loop && n.end != null && a.loop.start === n.time && a.loop.end === n.end);

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <p className="text-muted">Notes</p>
        {(notes?.length ?? 0) > 1 && (
          <button type="button" onClick={() => copy([...notes!].reverse())} className="text-muted transition-colors duration-150 ease-out hover:text-ink" title="Copy every note as a prompt">
            Copy all
          </button>
        )}
      </div>

      <div
        className={`flex flex-col rounded-[8px] border bg-surface/50 transition-colors duration-150 ease-out focus-within:border-black/[0.2] focus-within:bg-surface ${
          tool ? 'border-black/[0.2] bg-surface' : 'border-black/[0.08] hover:border-black/[0.14]'
        }`}
      >
        <AutoTextarea
          id={inputId}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              save();
            }
            if (e.key === 'Escape') {
              if (tool) a.setTool(null);
              else (e.target as HTMLTextAreaElement).blur();
            }
          }}
          disabled={busy}
          placeholder={placeholder}
          spellCheck
          className="min-h-8 w-full resize-none bg-transparent px-2 py-1.5 leading-[1.45] text-ink placeholder:text-black/30 focus:outline-none"
        />

        {(draft.region || draft.colors.length > 0 || draft.end != null) && (
          <div className="flex flex-wrap items-center gap-1.5 px-2 pb-2">
            {draft.region && (
              <span className="relative inline-flex">
                {draft.snapshot ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={draft.snapshot} alt="Marked area" className="h-12 max-w-[120px] rounded-[4px] object-cover shadow-[0_0_0_1px_rgba(0,0,0,0.08)]" />
                ) : (
                  <span className="flex h-12 items-center rounded-[4px] bg-well px-2 text-muted">Area</span>
                )}
                <button
                  type="button"
                  onClick={() => a.setDraft((d) => ({ ...d, region: null, snapshot: null, areaColors: [] }))}
                  aria-label="Remove the marked area"
                  className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-ink text-[11px] leading-none text-off-white"
                >
                  ×
                </button>
              </span>
            )}
            {draft.colors.map((hex) => (
              <Swatch key={hex} hex={hex} onRemove={() => a.setDraft((d) => ({ ...d, colors: d.colors.filter((c) => c !== hex) }))} />
            ))}
            {draft.end != null ? (
              <span className="inline-flex h-6 items-center gap-1 rounded-full bg-well pl-2 pr-1 tabular-nums text-ink/80">
                Clip {noteWhen(draft)}
                <button
                  type="button"
                  onClick={a.clearClip}
                  aria-label="Remove the clip"
                  className="flex h-4 w-4 items-center justify-center rounded-full text-[13px] leading-none text-muted transition-colors duration-150 ease-out hover:bg-black/[0.06] hover:text-ink"
                >
                  ×
                </button>
              </span>
            ) : (
              draft.time != null && <span className="tabular-nums text-muted">at {clock(draft.time)}</span>
            )}
          </div>
        )}

        {draft.areaColors.some((c) => !draft.colors.includes(c)) && (
          <div className="flex flex-wrap items-center gap-1.5 px-2 pb-2 text-muted">
            <span>In this area</span>
            {draft.areaColors
              .filter((c) => !draft.colors.includes(c))
              .map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => a.addColor(hex)}
                  title={`Add ${hex}`}
                  className={`h-5 w-5 rounded-full transition-transform duration-150 ease-out hover:scale-110 ${isLight(hex) ? 'shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)]' : ''}`}
                  style={{ background: hex }}
                />
              ))}
          </div>
        )}

        <div className="flex items-center gap-0.5 border-t border-black/[0.06] px-1 py-1">
          {a.canAnnotate && (
            <>
              <ToolButton active={tool === 'area'} onClick={() => a.setTool(tool === 'area' ? null : 'area')} title="Drag over the media to mark an area">
                <AreaIcon />
                {/* Shorter beside Clip, so the row stays on one line. */}
                {item.video ? 'Area' : 'Mark area'}
              </ToolButton>
              <ToolButton active={tool === 'color'} onClick={() => a.setTool(tool === 'color' ? null : 'color')} title="Click the media to pick colors">
                <DropIcon />
                {item.video ? 'Colors' : 'Pick colors'}
              </ToolButton>
              {item.video && (
                <ToolButton
                  active={draft.end != null}
                  onClick={() => (draft.end != null ? a.clearClip() : a.startClip())}
                  title="Make the note about a stretch of the video"
                >
                  <ClipIcon />
                  Clip
                </ToolButton>
              )}
            </>
          )}
          <span className="flex-1" />
          <button
            type="button"
            onClick={a.goFurther}
            disabled={!hasDraft || busy}
            title="Go further from this, without saving a note"
            aria-label="Go further from this, without saving a note"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-box text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink disabled:text-black/25 disabled:hover:bg-transparent"
          >
            <LeapIcon />
          </button>
          <button
            type="button"
            onClick={save}
            disabled={!hasDraft || busy}
            className="h-7 rounded-box px-2 text-ink transition-colors duration-150 ease-out hover:bg-black/[0.04] disabled:text-black/25 disabled:hover:bg-transparent"
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {(tool || draft.end != null) && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            className="overflow-hidden text-muted"
          >
            {tool === 'area'
              ? 'Drag over the image to mark an area. Esc to stop.'
              : tool === 'color'
                ? 'Click the image to pick colors, as many as you like. Esc to stop.'
                : 'Drag the ends on the video’s timeline to choose the clip. It plays on a loop while you write.'}
          </motion.p>
        )}
      </AnimatePresence>

      {notes === null && item.noteCount > 0 && <NotesSkeleton count={Math.min(item.noteCount, 3)} />}

      <AnimatePresence initial={false}>
        {(notes ?? []).map((n) => (
          <motion.div
            key={n.key}
            id={`note-${n.key}`}
            layout="position"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            onMouseEnter={() => n.region && a.setFocusKey(n.key)}
            onMouseLeave={() => a.setFocusKey(null)}
            className={`-mx-2 flex gap-3 rounded-[8px] px-2 py-2 transition-colors duration-150 ease-out ${a.focusKey === n.key ? 'bg-black/[0.03]' : ''}`}
          >
            {n.region && (
              <button
                type="button"
                onClick={() => {
                  a.setFocusKey(a.focusKey === n.key ? null : n.key);
                  a.playNote(n);
                }}
                className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[6px] bg-well shadow-[0_0_0_1px_rgba(0,0,0,0.06)]"
                aria-label={`Show note ${numberOf.get(n.key)} on the ${item.video ? 'video' : 'image'}`}
              >
                <RegionThumb note={n} item={item} />
              </button>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              {n.end != null && (
                <button
                  type="button"
                  onClick={() => a.playNote(n)}
                  aria-pressed={isLooping(n)}
                  title={isLooping(n) ? 'Stop looping' : 'Play this clip on a loop'}
                  className={`inline-flex h-6 w-fit items-center gap-1.5 rounded-full pl-1.5 pr-2 tabular-nums transition-colors duration-150 ease-out ${
                    isLooping(n) ? 'bg-ink text-off-white' : 'bg-well text-ink/80 hover:bg-black/[0.07]'
                  }`}
                >
                  {isLooping(n) ? <LoopIcon /> : <PlayIcon />}
                  {noteWhen(n)}
                </button>
              )}
              {n.text && <p className="whitespace-pre-wrap font-content">{n.text}</p>}
              {n.colors.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {n.colors.map((hex) => (
                    <Swatch key={hex} hex={hex} onClick={() => onFindColor(hex)} title={`${hex}: find items in this color`} />
                  ))}
                </div>
              )}
              <div className="flex items-center gap-2 text-muted">
                {n.region && <span className="tabular-nums text-black/30">{numberOf.get(n.key)}</span>}
                <span>{formatShort(n.at)}</span>
                {n.time != null && n.end == null && (
                  <button type="button" onClick={() => a.playNote(n)} className="tabular-nums transition-colors duration-150 ease-out hover:text-ink" title="Go to this frame">
                    {clock(n.time)}
                  </button>
                )}
                <span className="flex-1" />
                <Menu
                  label="Note actions"
                  triggerClassName="-my-1 flex h-7 w-7 items-center justify-center rounded-box text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink"
                  trigger={
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
                      <circle cx="3" cy="7" r="1.1" />
                      <circle cx="7" cy="7" r="1.1" />
                      <circle cx="11" cy="7" r="1.1" />
                    </svg>
                  }
                  items={[
                    { label: 'Copy as prompt', onSelect: () => copy([n]) },
                    { label: 'Research this…', onSelect: () => research(n) },
                    { kind: 'divider' },
                    { label: 'Delete…', onSelect: () => remove(n) },
                  ]}
                />
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </section>
  );
}

/** The saved snapshot of a note's area, or (for older notes without one) a live crop of the still. */
function RegionThumb({ note, item }: { note: Note; item: LibraryItem }) {
  if (note.snapshot) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`${note.snapshot}?w=224&auto=format`} alt="" className="h-full w-full object-cover" />;
  }
  const r = note.region!;
  const src = item.image ? `${item.image}?w=800&auto=format` : item.thumb;
  if (!src) return null;
  // Scale the whole image so the area fills the square, then shift it into view.
  const s = 1 / Math.max(r.w, r.h);
  return (
    <span
      className="absolute inset-0 bg-no-repeat"
      style={{
        backgroundImage: `url(${src})`,
        backgroundSize: `${s * 100}% auto`,
        backgroundPosition: `${(r.x / Math.max(1e-6, 1 - r.w)) * 100}% ${(r.y / Math.max(1e-6, 1 - r.h)) * 100}%`,
      }}
    />
  );
}
