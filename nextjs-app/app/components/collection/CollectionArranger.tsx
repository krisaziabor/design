'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import LibraryTile from '@/app/components/library/LibraryTile';
import { columnCountFor, GAP, intoColumns, MIN_COLUMN_WIDTH, tileAspect } from '@/app/components/library/MasonryGrid';
import { toast } from '@/app/components/shell/toast';
import { collectionTitle, type CollectionPage } from '@/app/lib/collection-page';
import type { LibraryItem } from '@/app/lib/library-types';
import { hostOf } from '@/app/lib/related';
import { stackBySource } from '@/app/lib/source-group';

/**
 * A collection's designs and resources, to put in order: the shared page's own grid and list,
 * where everything can be picked up. Each move saves by itself.
 */

type Orders = { designs: string[]; resources: string[] };
type Box = { x: number; y: number; w: number; h: number };
type Layout = { boxes: Map<string, Box>; height: number };

const same = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);
const equal = (a: Orders, b: Orders) => same(a.designs, b.designs) && same(a.resources, b.resources);
const newest = (items: LibraryItem[]) => [...items].sort((a, b) => (b.dateAdded ?? '').localeCompare(a.dateAdded ?? ''));

const ROW = 57;
/** How close to the top or bottom of the window (px) something carried makes the page scroll. */
const EDGE = 88;
/** A finger must rest this long (ms) to pick something up, so a swipe still scrolls. */
const HOLD = 220;
const noop = () => {};

const quiet =
  'flex h-7 items-center whitespace-nowrap rounded-box px-2 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink disabled:pointer-events-none disabled:opacity-40';

export default function CollectionArranger({ page, back }: { page: CollectionPage; /** Where Done goes. */ back: string }) {
  const router = useRouter();
  // Things from one source are one tile here as they are on the page, and move together.
  const { byId, stacks, first, usual } = useMemo(() => {
    const now = stackBySource(page.designs);
    const byDate = stackBySource(newest(page.designs));
    return {
      byId: new Map([...page.designs, ...page.resources].map((it) => [it.id, it])),
      stacks: now.stacks,
      first: { designs: now.leads.map((it) => it.id), resources: page.resources.map((it) => it.id) },
      usual: { designs: byDate.leads.map((it) => it.id), resources: newest(page.resources).map((it) => it.id) },
    };
  }, [page]);

  const [orders, setOrders] = useState<Orders>(first);
  const [undo, setUndo] = useState<Orders[]>([]);
  const latest = useRef(orders);

  const toSave = useCallback(
    (o: Orders) => (equal(o, usual) ? null : [...o.designs.flatMap((id) => stacks.get(id)?.map((it) => it.id) ?? [id]), ...o.resources]),
    [stacks, usual],
  );
  const { save, finish, label } = useSaving(page.id, first, toSave);

  const put = useCallback(
    (next: Orders) => {
      latest.current = next;
      setOrders(next);
      save(next);
    },
    [save],
  );
  const change = useCallback(
    (next: Orders) => {
      const before = latest.current;
      if (equal(before, next)) return;
      setUndo((u) => [...u, before]);
      put(next);
    },
    [put],
  );
  const setDesigns = useCallback((designs: string[]) => change({ ...latest.current, designs }), [change]);
  const setResources = useCallback((resources: string[]) => change({ ...latest.current, resources }), [change]);

  const takeBack = useCallback(() => {
    const last = undo.at(-1);
    if (!last) return;
    setUndo((u) => u.slice(0, -1));
    put(last);
  }, [undo, put]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        takeBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [takeBack]);

  const [leaving, setLeaving] = useState(false);
  const done = async () => {
    setLeaving(true);
    if (await finish()) {
      router.push(back);
      router.refresh();
    } else setLeaving(false);
  };

  const masonry = useCallback(
    (ids: string[], width: number): Layout => {
      const columns = columnCountFor(width, MIN_COLUMN_WIDTH, GAP);
      const w = (width - GAP * (columns - 1)) / columns;
      const boxes = new Map<string, Box>();
      let height = 0;
      intoColumns(ids.map((id) => byId.get(id)!), columns, w).forEach((col, c) =>
        col.forEach(({ item, top }) => {
          const h = w / tileAspect(item);
          boxes.set(item.id, { x: c * (w + GAP), y: top, w, h });
          height = Math.max(height, top + h);
        }),
      );
      return { boxes, height };
    },
    [byId],
  );
  const rows = useCallback((ids: string[], width: number): Layout => ({ boxes: new Map(ids.map((id, i) => [id, { x: 0, y: i * ROW, w: width, h: ROW }])), height: ids.length * ROW }), []);
  const place = useMemo(() => new Map(first.designs.map((id, i) => [id, i])), [first]);

  return (
    <div className="min-h-dvh bg-off-white px-4 pb-28 text-[14px] leading-[1.4] text-ink md:px-6">
      <header className="pb-6 pt-8 md:pt-10">
        <h1 className="font-content">{collectionTitle(page.name)}</h1>
        <p className="text-muted">Drag into order. Anything added later goes at the end.</p>
      </header>

      {orders.designs.length > 0 && (
        <Area
          ids={orders.designs}
          layout={masonry}
          onChange={setDesigns}
          name={(id) => byId.get(id)!.title}
          render={(id, i, width) => (
            <>
              <LibraryTile
                item={byId.get(id)!}
                index={place.get(id) ?? 0}
                selected={false}
                cursor={false}
                stack={stacks.get(id)?.length}
                pinned={false}
                canPin={false}
                caption={false}
                displayWidth={width}
                onOpen={noop}
                onTogglePin={noop}
                onHover={noop}
              />
              <span className="absolute bottom-1.5 left-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-[11px] tabular-nums text-[#3f3f3f] shadow-[0_0_0_1px_rgba(0,0,0,0.12),0_2px_6px_rgba(0,0,0,0.16)]">{i + 1}</span>
            </>
          )}
        />
      )}

      {orders.resources.length > 0 && (
        <section className={orders.designs.length ? 'mt-12' : undefined}>
          <h2 className="mb-2 font-content italic text-muted">Resources</h2>
          <div className="border-t border-hairline">
            <Area
              ids={orders.resources}
              layout={rows}
              onChange={setResources}
              name={(id) => byId.get(id)!.title}
              row
              render={(id, i) => {
                const it = byId.get(id)!;
                return (
                  <div className="flex h-full items-center gap-3 border-b border-hairline bg-off-white pr-12">
                    <span className="w-6 shrink-0 text-right tabular-nums text-muted">{i + 1}</span>
                    <span className="block h-10 w-16 shrink-0 overflow-hidden rounded-tile bg-well shadow-[inset_0_0_0_1px_rgb(var(--tint)/0.07)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {it.thumb && <img src={it.thumb} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" />}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-content">{it.title}</span>
                    <span className="hidden max-w-[220px] truncate text-muted sm:inline">{hostOf(it.url)}</span>
                  </div>
                );
              }}
            />
          </div>
        </section>
      )}

      <div className="fixed bottom-4 left-1/2 z-30 flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-1 rounded-[10px] border border-hairline bg-off-white/95 p-1 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_14px_36px_-14px_rgba(0,0,0,0.22)] backdrop-blur-md">
        {label && (
          <span role="status" className="whitespace-nowrap px-2 text-muted">
            {label}
          </span>
        )}
        <button type="button" className={quiet} onClick={takeBack} disabled={!undo.length} title="Undo  ⌘z">
          Undo
        </button>
        <button type="button" className={quiet} onClick={() => change(usual)} disabled={equal(orders, usual)} title="Back to the usual order, with new things at the top">
          Newest first
        </button>
        <button type="button" className={`${quiet} !text-ink`} onClick={() => void done()} disabled={leaving}>
          Done
        </button>
      </div>
    </div>
  );
}

type Grab = { id: string; pointer: number; dx: number; dy: number; startX: number; startY: number; x: number; y: number; from: string[]; moving: boolean };

const moved = (ids: string[], id: string, to: number) => {
  const next = ids.filter((x) => x !== id);
  next.splice(to, 0, id);
  return next;
};

/**
 * Things laid out in order, to pick up and put elsewhere. Where something would land is the
 * place whose own spot is nearest to where it's held: every place is tried, so the answer
 * depends only on the pointer and never flickers as the rest make room.
 */
function Area({
  ids,
  layout,
  onChange,
  name,
  render,
  row = false,
}: {
  ids: string[];
  layout: (ids: string[], width: number) => Layout;
  onChange: (ids: string[]) => void;
  name: (id: string) => string;
  render: (id: string, index: number, width: number) => React.ReactNode;
  row?: boolean;
}) {
  const canvas = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = canvas.current!;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** While something's carried: where it is, and the order if it were let go. */
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; ids: string[] } | null>(null);
  const grab = useRef<Grab | null>(null);
  const held = useRef<string[] | null>(null);
  const hold = useRef<number | undefined>(undefined);
  const live = useRef({ ids, layout, width, onChange });
  live.current = { ids, layout, width, onChange };

  const follow = useCallback(() => {
    const g = grab.current;
    const box = canvas.current?.getBoundingClientRect();
    if (!g?.moving || !box) return;
    const { layout, width } = live.current;
    const x = g.x - box.left - g.dx;
    const y = g.y - box.top - g.dy;
    let best = g.from;
    let nearest = Infinity;
    for (let i = 0; i < g.from.length; i++) {
      const next = moved(g.from, g.id, i);
      const b = layout(next, width).boxes.get(g.id)!;
      const far = Math.hypot(b.x - x, b.y - y);
      if (far < nearest) [best, nearest] = [next, far];
    }
    held.current = best;
    setDrag({ id: g.id, x, y, ids: best });
  }, []);

  const drop = useCallback((cancel = false) => {
    window.clearTimeout(hold.current);
    const g = grab.current;
    grab.current = null;
    if (!g?.moving) return;
    if (!cancel && held.current) live.current.onChange(held.current);
    setDrag(null);
  }, []);

  const lift = useCallback(() => {
    const g = grab.current;
    if (!g || g.moving) return;
    g.moving = true;
    follow();
  }, [follow]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const g = grab.current;
      if (!g || e.pointerId !== g.pointer) return;
      g.x = e.clientX;
      g.y = e.clientY;
      const far = Math.hypot(g.x - g.startX, g.y - g.startY) > 4;
      if (g.moving) follow();
      else if (far && e.pointerType === 'mouse') lift();
      // A finger that moves before the hold is up is scrolling.
      else if (far) drop();
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId === grab.current?.pointer) drop(e.type === 'pointercancel');
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && grab.current?.moving) {
        e.preventDefault();
        drop(true);
      }
    };
    // While a finger is carrying something, the page mustn't scroll under it.
    const onTouch = (e: TouchEvent) => {
      if (grab.current?.moving) e.preventDefault();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    window.addEventListener('touchmove', onTouch, { passive: false });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('touchmove', onTouch);
    };
  }, [follow, lift, drop]);

  const carrying = drag !== null;
  useEffect(() => {
    if (!carrying) return;
    let frame = 0;
    const tick = () => {
      const g = grab.current;
      if (g) {
        const before = window.scrollY;
        if (g.y < EDGE) window.scrollBy(0, -Math.ceil((EDGE - g.y) / 6));
        else if (g.y > window.innerHeight - EDGE) window.scrollBy(0, Math.ceil((g.y - window.innerHeight + EDGE) / 6));
        if (window.scrollY !== before) follow();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [carrying, follow]);

  const shown = drag?.ids ?? ids;
  const { boxes, height } = useMemo(() => (width ? layout(shown, width) : { boxes: new Map<string, Box>(), height: 0 }), [layout, shown, width]);
  const landing = drag && boxes.get(drag.id);
  // In a fixed order on the page, so nothing reloads or loses the keyboard when it changes place.
  const steady = useMemo(() => shown.map((id, i) => ({ id, i })).sort((a, b) => (a.id < b.id ? -1 : 1)), [shown]);

  const onKey = (e: React.KeyboardEvent<HTMLDivElement>, id: string, i: number) => {
    if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey || grab.current) return;
    const to = { ArrowLeft: i - 1, ArrowUp: i - 1, ArrowRight: i + 1, ArrowDown: i + 1, Home: 0, End: ids.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    if (to < 0 || to >= ids.length) return;
    onChange(moved(ids, id, to));
    const tile = e.currentTarget;
    requestAnimationFrame(() => tile.scrollIntoView({ block: 'nearest' }));
  };

  return (
    <div ref={canvas} className="relative" style={{ height }}>
      {landing && <div aria-hidden className="absolute rounded-tile bg-black/[0.04] shadow-[inset_0_0_0_1px_rgb(var(--tint)/0.08)]" style={{ left: landing.x, top: landing.y, width: landing.w, height: landing.h }} />}
      {width > 0 &&
        steady.map(({ id, i }) => {
          const b = boxes.get(id)!;
          const carried = drag?.id === id;
          return (
            <div
              key={id}
              role="button"
              tabIndex={0}
              data-arrange={id}
              aria-label={`${name(id)}. ${i + 1} of ${ids.length}. Arrow keys move it, Home puts it first.`}
              onPointerDown={(e) => {
                if (e.button !== 0 || grab.current || (e.target as HTMLElement).closest('button')) return;
                const r = e.currentTarget.getBoundingClientRect();
                const at = { x: e.clientX, y: e.clientY };
                grab.current = { id, pointer: e.pointerId, dx: at.x - r.left, dy: at.y - r.top, startX: at.x, startY: at.y, ...at, from: ids, moving: false };
                if (e.pointerType !== 'mouse') hold.current = window.setTimeout(lift, HOLD);
              }}
              onKeyDown={(e) => onKey(e, id, i)}
              onContextMenu={(e) => grab.current && e.preventDefault()}
              className={`group absolute select-none rounded-tile focus:outline-none focus-visible:z-[1] focus-visible:ring-2 focus-visible:ring-ink/50 [-webkit-touch-callout:none] ${
                carried
                  ? 'z-10 cursor-grabbing shadow-[0_1px_2px_rgba(0,0,0,0.04),0_14px_36px_-14px_rgba(0,0,0,0.3)]'
                  : 'cursor-grab transition-[left,top] duration-[260ms] ease-[cubic-bezier(0.645,0.045,0.355,1)] motion-reduce:transition-none'
              }`}
              style={{ left: carried ? drag.x : b.x, top: carried ? drag.y : b.y, width: b.w, height: b.h }}
            >
              {/* Only something to carry: nothing on it opens or plays. */}
              <div {...{ inert: true }} className="pointer-events-none h-full">
                {render(id, i, b.w)}
              </div>
              {i > 0 && !drag && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => onChange(moved(ids, id, 0))}
                  aria-label={`Put ${name(id)} first`}
                  title="Put it first"
                  className={`absolute right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#3f3f3f] opacity-0 shadow-[0_0_0_1px_rgba(0,0,0,0.12),0_2px_6px_rgba(0,0,0,0.16)] transition-opacity duration-150 ease-out hover:text-black group-hover:opacity-100 group-focus-visible:opacity-100 touch:opacity-100 ${row ? 'top-[14px]' : 'top-1.5'}`}
                >
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M3 2.5h8M7 11.5v-6M4.5 8 7 5.5 9.5 8" />
                  </svg>
                </button>
              )}
            </div>
          );
        })}
    </div>
  );
}

/** Saves the newest order shortly after it settles, one request at a time. */
function useSaving(collection: string, initial: Orders, toSave: (o: Orders) => string[] | null) {
  const [label, setLabel] = useState<string | null>(null);
  const body = useRef(toSave);
  body.current = toSave;
  const [api] = useState(() => {
    let wanted = initial;
    let stored = initial;
    let timer: number | undefined;
    let last: Promise<unknown> = Promise.resolve();
    const send = async () => {
      if (wanted === stored) return;
      const sending = wanted;
      const res = await fetch('/api/library-collections', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: collection, order: body.current(sending) }),
        // Leaving the page right after a move still saves it.
        keepalive: true,
      }).catch(() => null);
      if (res?.ok) stored = sending;
      if (wanted !== sending) return;
      setLabel(res?.ok ? 'Saved' : 'Not saved');
      if (!res?.ok) toast.error('Couldn’t save the order', { action: { label: 'Try again', onClick: () => void finish() } });
    };
    /** Everything up to now, saved. False when it couldn't be. */
    const finish = async () => {
      window.clearTimeout(timer);
      last = last.then(send);
      await last;
      return stored === wanted;
    };
    return {
      finish,
      save(next: Orders) {
        wanted = next;
        setLabel('Saving…');
        window.clearTimeout(timer);
        timer = window.setTimeout(() => void finish(), 400);
      },
    };
  });
  useEffect(() => {
    const flush = () => void api.finish();
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [api]);
  return { ...api, label };
}
