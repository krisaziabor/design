'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from 'motion/react';
import CursorTooltip from '@/app/components/library/CursorTooltip';
import { GAP, MIN_COLUMN_WIDTH } from '@/app/components/library/MasonryGrid';
import { DOCK_CARD } from '@/app/components/shell/dock';
import { isFailed, isFiled, whyFailed, type Capture } from '@/app/lib/capture-types';
import type { LibraryCollection, LibraryTypeDef } from '@/app/lib/library-types';
import { DURATION, EASE_IN_OUT, EASE_OUT } from '@/app/lib/motion';
import { sizedImage } from './CaptureEditor';

const MAX_COLUMNS = 8;
/** Beyond these a picture sits inside its box instead of filling it, so nothing is ever cropped. */
const MIN_ASPECT = 0.5;
const MAX_ASPECT = 2.6;

const CARD_WIDTH = 360;
/** Below this the card has no room beside a picture, so it floats at the bottom of the screen. */
const SHEET_BELOW = 640;
/** The top bar, and the space kept around the card and a picture jumped to. */
const TOP = 56;
const EDGE = 16;

type Place = { x: number; y: number; w: number; h: number };
/** The picture being looked at, and whether its card is open. `reveal`: scroll to it (it was reached by key, not pointed at). */
export type Pick = { id: string; open: boolean; reveal: boolean };

/**
 * What's waiting, as a wall of pictures across the whole page: masonry, like the library.
 * Pointing at one names it and says where it's going; pressing it opens a card that floats
 * beside it. Tiles keep their place in the page and glide when one before them leaves.
 */
export default function ReviewWall({
  items,
  pick,
  adding,
  types,
  collections,
  onPick,
  onReach,
  card,
}: {
  items: Capture[];
  pick: Pick | null;
  adding: Set<string>;
  types: LibraryTypeDef[];
  collections: LibraryCollection[];
  onPick: (pick: Pick) => void;
  /** Focus landed on a picture (by Tab): pick it, leaving the card open or closed as it is. */
  onReach: (id: string) => void;
  /** What the floating card holds. */
  card: (c: Capture) => React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [viewHeight, setViewHeight] = useState(800);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    const onResize = () => setViewHeight(window.innerHeight);
    onResize();
    window.addEventListener('resize', onResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, []);

  // A few items get big tiles. Working through a longer list doesn't make the last few grow.
  const [most, setMost] = useState(items.length);
  if (items.length > most) setMost(items.length);
  const columns = Math.max(2, Math.min(MAX_COLUMNS, most, Math.floor((width + GAP) / (MIN_COLUMN_WIDTH + GAP))));
  const tileWidth = (width - GAP * (columns - 1)) / columns;

  const { places, height } = useMemo(() => {
    const bottoms: number[] = new Array(columns).fill(0);
    const map = new Map<string, Place>();
    for (const c of items) {
      let col = 0;
      for (let i = 1; i < columns; i++) if (bottoms[i] < bottoms[col] - 1) col = i;
      // A link with no picture yet takes the shape preview images usually have.
      const aspect = c.width && c.height ? c.width / c.height : c.kind === 'link' ? 1200 / 630 : 4 / 3;
      const h = Math.min(tileWidth / Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, aspect)), Math.max(320, (viewHeight - TOP) * 0.8));
      map.set(c.id, { x: col * (tileWidth + GAP), y: bottoms[col], w: tileWidth, h });
      bottoms[col] += h + GAP;
    }
    return { places: map, height: Math.max(0, ...bottoms) };
  }, [items, columns, tileWidth, viewHeight]);

  // Tiles glide when the list changes, and simply follow when the window does.
  const drawnAt = useRef(0);
  const glide = drawnAt.current === width;
  useEffect(() => {
    drawnAt.current = width;
  }, [width]);

  // ── What the pointer is on ──
  const [hovered, setHovered] = useState<string | null>(null);
  const names = useMemo(() => new Map([...types.map((t) => [t.id, t.name] as const), ...collections.map((c) => [c.id, c.name] as const)]), [types, collections]);
  const pointed = items.find((c) => c.id === hovered);
  // The open card already says it.
  const tip = pointed && !(pick?.open && pick.id === pointed.id) ? pointed : null;

  const open = pick?.open ? items.find((c) => c.id === pick.id) : undefined;

  return (
    <div ref={ref} className="relative" style={{ height }}>
      <ul aria-label="Waiting for review">
        <AnimatePresence initial={false}>
          {width > 0 &&
            items.map((c) => {
              const p = places.get(c.id)!;
              return (
                <motion.li
                  key={c.id}
                  id={`review-${c.id}`}
                  className="absolute left-0 top-0"
                  style={{ width: p.w }}
                  initial={{ opacity: 0, x: p.x, y: p.y + 6 }}
                  animate={{ opacity: 1, x: p.x, y: p.y }}
                  exit={{ opacity: 0, transition: { duration: DURATION.fast, ease: EASE_OUT } }}
                  transition={glide ? { duration: DURATION.panel, ease: EASE_IN_OUT } : { duration: 0 }}
                >
                  <Tile
                    capture={c}
                    box={p}
                    where={whereTo(c, names, adding.has(c.id))}
                    picked={pick?.id === c.id}
                    open={open?.id === c.id}
                    hovered={hovered === c.id}
                    adding={adding.has(c.id)}
                    onPick={onPick}
                    onReach={onReach}
                    onHover={setHovered}
                  />
                </motion.li>
              );
            })}
        </AnimatePresence>
      </ul>
      {width > 0 && (
        <FloatingCard
          id={open?.id ?? null}
          label={open?.title ?? ''}
          place={open ? places.get(open.id)! : null}
          target={pick?.reveal ? (places.get(pick.id) ?? null) : null}
          wallWidth={width}
          viewHeight={viewHeight}
          glide={glide}
        >
          {open && card(open)}
        </FloatingCard>
      )}
      <CursorTooltip text={tip?.title ?? null} detail={tip ? whereTo(tip, names, adding.has(tip.id)) : null} />
    </div>
  );
}

/** Where it's going, or what it's waiting for. */
function whereTo(c: Capture, names: Map<string, string>, adding: boolean) {
  if (adding) return 'Adding…';
  if (c.working) return 'Filing…';
  if (isFailed(c)) return whyFailed(c.failed!);
  if (!isFiled(c)) return 'Needs a Type';
  const f = c.filing;
  const first = f.section === 'library' ? f.typeId && names.get(f.typeId) : `Resources, ${f.resourceGroup}`;
  return [first, ...f.collectionIds.map((id) => names.get(id))].filter(Boolean).join(' · ');
}

/**
 * The details of the open item, floating over the wall next to its picture. It's part of the
 * wall, so it scrolls with it, and glides along when the open item changes or moves.
 */
function FloatingCard({
  id,
  label,
  place,
  target,
  wallWidth,
  viewHeight,
  glide,
  children,
}: {
  id: string | null;
  label: string;
  place: Place | null;
  /** A picture to bring into view, whether or not its card is open. */
  target: Place | null;
  wallWidth: number;
  viewHeight: number;
  glide: boolean;
  children: React.ReactNode;
}) {
  const sheet = wallWidth < SHEET_BELOW;
  const still = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const wrap = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const shown = useRef<string | null>(null);
  const [side, setSide] = useState<'left' | 'right'>('right');
  const px = place?.x;
  const py = place?.y;

  // Bring the picture into view first, so the card is placed against where the page ends up.
  const reveal = useCallback(
    (p: Place) => {
      const top = (wrap.current?.parentElement?.getBoundingClientRect().top ?? 0) + p.y;
      const floor = window.innerHeight - EDGE - (sheet && cardRef.current ? cardRef.current.offsetHeight + 8 : 0);
      const by = top < TOP + 8 ? top - TOP - 8 : top + p.h > floor ? Math.min(top + p.h - floor, top - TOP - 8) : 0;
      if (Math.abs(by) < 1) return;
      const before = window.scrollY;
      window.scrollBy({ top: by, behavior: 'instant' });
      // The card stays where it was on screen, and glides from there.
      y.jump(y.get() + window.scrollY - before);
    },
    [sheet, y],
  );
  useLayoutEffect(() => {
    if (target) reveal(target);
    // Only when a different one is reached, not each time the wall settles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.x, target?.y, reveal]);
  useLayoutEffect(() => {
    if (sheet && place) reveal(place);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, sheet]);

  useLayoutEffect(() => {
    const el = cardRef.current;
    const wall = wrap.current?.parentElement;
    if (!id || !place || !el || !wall || sheet) {
      if (!id) shown.current = null;
      return;
    }
    const roomRight = wallWidth + EDGE - (place.x + place.w + GAP);
    const roomLeft = place.x - GAP + EDGE;
    const right = roomRight >= CARD_WIDTH || roomRight >= roomLeft;
    const left = right ? Math.min(place.x + place.w + GAP, wallWidth + EDGE - CARD_WIDTH) : Math.max(-EDGE, place.x - GAP - CARD_WIDTH);
    setSide(right ? 'right' : 'left');

    /** Level with the picture, or as near as keeps the whole card on screen. */
    const inView = (from: number) => {
      const off = wall.getBoundingClientRect().top;
      return Math.max(TOP + 8 - off, Math.min(from, window.innerHeight - EDGE - off - el.offsetHeight));
    };
    const top = inView(place.y);
    let moves: { stop: () => void }[] = [];
    if (shown.current && glide && !still) {
      const t = { duration: DURATION.panel, ease: EASE_IN_OUT };
      moves = [animate(x, left, t), animate(y, top, t)];
    } else {
      x.jump(left);
      y.jump(top);
    }
    shown.current = id;

    // Growing (a search for a collection, a long note) lifts it only as far as it needs.
    let tall = el.offsetHeight;
    const ro = new ResizeObserver(() => {
      if (el.offsetHeight === tall) return;
      const grew = el.offsetHeight > tall;
      tall = el.offsetHeight;
      const off = wall.getBoundingClientRect().top;
      const over = y.get() + tall + off - (window.innerHeight - EDGE);
      if (!grew || over <= 0) return;
      moves.forEach((m) => m.stop());
      x.jump(left);
      y.jump(Math.max(TOP + 8 - off, y.get() - over));
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      moves.forEach((m) => m.stop());
    };
    // Follows the picture; `place` itself is a new object each time the wall is laid out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, px, py, place?.w, sheet, wallWidth, viewHeight]);

  return (
    <motion.div
      ref={wrap}
      className={sheet ? 'fixed inset-x-2 bottom-[max(8px,env(safe-area-inset-bottom))] z-[59]' : 'absolute left-0 top-0 z-10'}
      style={sheet ? undefined : { x, y, width: CARD_WIDTH }}
    >
      <AnimatePresence>
        {id && (
          <motion.div
            key="card"
            ref={cardRef}
            role="dialog"
            aria-label={label}
            data-review-card
            className={`${DOCK_CARD} flex flex-col overflow-hidden`}
            style={{
              maxHeight: sheet ? '62dvh' : `calc(100dvh - ${TOP + 8 + EDGE}px)`,
              transformOrigin: sheet ? 'bottom center' : side === 'right' ? 'top left' : 'top right',
            }}
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: DURATION.fast, ease: EASE_OUT } }}
            transition={{ duration: DURATION.standard, ease: EASE_OUT }}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function Tile({
  capture: c,
  box,
  where,
  picked,
  open,
  hovered,
  adding,
  onPick,
  onReach,
  onHover,
}: {
  capture: Capture;
  box: Place;
  where: string;
  picked: boolean;
  open: boolean;
  hovered: boolean;
  adding: boolean;
  onPick: (pick: Pick) => void;
  onReach: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const [loaded, setLoaded] = useState(false);
  // A cached picture can be done before onLoad is listening.
  const imgRef = useCallback((el: HTMLImageElement | null) => {
    if (el?.complete && el.naturalWidth > 0) setLoaded(true);
  }, []);
  const still = useReducedMotion();
  const play = c.video && (picked || hovered) && !still;
  // Whole steps, so resizing the window doesn't ask for a new picture at every pixel.
  const pixels = Math.ceil((box.w * (typeof window === 'undefined' ? 2 : window.devicePixelRatio)) / 160) * 160;

  return (
    <button
      type="button"
      data-review-tile
      onClick={() => onPick({ id: c.id, open: !open, reveal: false })}
      // Tabbing through picks too; a press is left to onClick.
      onFocus={(e) => e.currentTarget.matches(':focus-visible') && onReach(c.id)}
      onPointerEnter={(e) => e.pointerType !== 'touch' && onHover(c.id)}
      onPointerLeave={() => onHover(null)}
      aria-label={`${c.title}. ${where}`}
      aria-expanded={open}
      aria-current={picked || undefined}
      className={`relative block w-full overflow-hidden rounded-box bg-well outline-none transition-[opacity,box-shadow] duration-150 ease-out ${adding ? 'opacity-50' : ''}`}
      style={{
        height: box.h,
        boxShadow: picked ? '0 0 0 2px rgb(var(--bg)), 0 0 0 3.5px rgb(var(--ink) / 0.7)' : '0 0 0 0 rgb(var(--bg)), 0 0 0 0 rgb(var(--ink) / 0)',
      }}
    >
      {!c.image && <span className="absolute inset-0 grid place-items-center px-4 text-muted"><span className="max-w-full truncate">{c.host}</span></span>}
      {c.image && (
        // Small pictures stay their own size rather than being blown up.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={imgRef}
          src={sizedImage(c, pixels)!}
          alt=""
          draggable={false}
          decoding="async"
          onLoad={() => setLoaded(true)}
          className={`absolute inset-0 h-full w-full object-scale-down transition-opacity duration-200 ease-out ${loaded ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      {play && <video src={c.video!} muted loop playsInline autoPlay preload="auto" className="absolute inset-0 h-full w-full object-contain" />}
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-box shadow-[inset_0_0_0_1px_rgb(var(--tint)/0.07)]" />
    </button>
  );
}
