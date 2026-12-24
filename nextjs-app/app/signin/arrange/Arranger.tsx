'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { toast } from '@/app/components/shell/toast';
import { OPENING } from '../opening';
import { PasswordForm } from '../PasswordForm';
import { SigninFrame } from '../SigninFrame';
import { columnWidth, placed, slot, WALL_FRAME } from '../Wall';
import { WallTile } from '../WallTile';
import { GAP, type WallDesign } from '../wall-layout';

type Columns = WallDesign[][];
/** The design being carried: where it is on the wall, in px, and where it was picked up. */
type Drag = { id: string; x: number; y: number };
type Grab = { id: string; pointer: number; dx: number; dy: number; startX: number; startY: number; x: number; y: number; from: Columns; moving: boolean };

const quiet =
  'flex h-7 items-center rounded-box px-2 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink disabled:pointer-events-none disabled:opacity-40';

/** How close to the wall's top or bottom edge (px) a carried design makes it scroll. */
const EDGE = 72;
/** A finger must rest this long (ms) to pick a design up, so a swipe still scrolls. */
const HOLD = 220;

const same = (a: Columns, b: Columns) => JSON.stringify(a.map((c) => c.map((d) => d.id))) === JSON.stringify(b.map((c) => c.map((d) => d.id)));

/** `columns` with one design moved to a place counted without it. */
function moved(columns: Columns, id: string, column: number, row: number): Columns {
  const design = columns.flat().find((d) => d.id === id);
  if (!design) return columns;
  const next = columns.map((c) => c.filter((d) => d.id !== id));
  next[column].splice(row, 0, design);
  return next;
}

export function Arranger({ initial }: { initial: Columns }) {
  const [columns, setColumns] = useState(initial);
  const [undo, setUndo] = useState<Columns[]>([]);
  const [drag, setDrag] = useState<Drag | null>(null);
  // Playing the opening again draws the page afresh; the tiles count their turns from `at`.
  const [play, setPlay] = useState({ run: 0, at: 0 });
  const wall = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const grab = useRef<Grab | null>(null);
  const hold = useRef<number | undefined>(undefined);
  const latest = useRef(columns);
  const { save, label } = useSaving(initial);

  const put = useCallback((next: Columns) => {
    latest.current = next;
    setColumns(next);
  }, []);

  /** Keep a finished move: one step to undo, and saved. */
  const keep = useCallback(
    (from: Columns, next: Columns) => {
      put(next);
      if (same(from, next)) return;
      setUndo((u) => [...u, from]);
      save(next);
    },
    [put, save],
  );

  /** Follow the pointer, and open a gap where the design would land. */
  const follow = useCallback(() => {
    const g = grab.current;
    const box = canvas.current?.getBoundingClientRect();
    if (!g?.moving || !box) return;
    const x = g.x - box.left;
    const y = g.y - box.top;
    setDrag({ id: g.id, x: x - g.dx, y: y - g.dy });
    const cols = latest.current;
    const width = (box.width - (cols.length - 1) * GAP) / cols.length;
    const column = Math.max(0, Math.min(cols.length - 1, Math.floor((x + GAP / 2) / (width + GAP))));
    // Counted without the carried design, so the gap opening never changes the answer.
    let top = 0;
    let row = 0;
    for (const d of cols[column]) {
      if (d.id === g.id) continue;
      const h = width / d.aspect;
      if (y < top + h / 2) break;
      top += h + GAP;
      row++;
    }
    const next = moved(cols, g.id, column, row);
    if (!same(cols, next)) put(next);
  }, [put]);

  const drop = useCallback(
    (cancel = false) => {
      window.clearTimeout(hold.current);
      const g = grab.current;
      grab.current = null;
      if (!g?.moving) return;
      setDrag(null);
      if (cancel) put(g.from);
      else keep(g.from, latest.current);
    },
    [keep, put],
  );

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
    // While a finger is carrying a design, the page mustn't scroll under it.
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

  // Carrying a design to the top or bottom edge brings the rest of the wall into view.
  const carrying = drag !== null;
  useEffect(() => {
    if (!carrying) return;
    let frame = 0;
    const tick = () => {
      const w = wall.current;
      const g = grab.current;
      if (w && g) {
        const box = w.getBoundingClientRect();
        const before = w.scrollTop;
        if (g.y < box.top + EDGE) w.scrollTop -= Math.ceil((box.top + EDGE - g.y) / 8);
        else if (g.y > box.bottom - EDGE) w.scrollTop += Math.ceil((g.y - box.bottom + EDGE) / 8);
        if (w.scrollTop !== before) follow();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [carrying, follow]);

  const pickUp = (e: React.PointerEvent<HTMLDivElement>, id: string) => {
    if (e.button !== 0 || grab.current) return;
    const box = e.currentTarget.getBoundingClientRect();
    const at = { x: e.clientX, y: e.clientY };
    grab.current = {
      id,
      pointer: e.pointerId,
      dx: at.x - box.left,
      dy: at.y - box.top,
      startX: at.x,
      startY: at.y,
      ...at,
      from: latest.current,
      moving: false,
    };
    if (e.pointerType !== 'mouse') hold.current = window.setTimeout(lift, HOLD);
  };

  const onTileKey = (e: React.KeyboardEvent<HTMLDivElement>, column: number, row: number, id: string) => {
    if (e.metaKey || e.ctrlKey || e.altKey || grab.current) return;
    const cols = latest.current;
    const to = {
      ArrowUp: [column, row - 1],
      ArrowDown: [column, row + 1],
      ArrowLeft: [column - 1, row],
      ArrowRight: [column + 1, row],
    }[e.key];
    if (!to) return;
    e.preventDefault();
    const [c, r] = to;
    if (!cols[c] || r < 0 || (c === column && r >= cols[c].length)) return;
    keep(cols, moved(cols, id, c, Math.min(r, cols[c].length)));
    const tile = e.currentTarget;
    requestAnimationFrame(() => tile.scrollIntoView({ block: 'nearest' }));
  };

  const back = useCallback(() => {
    const last = undo.at(-1);
    if (!last || grab.current) return;
    setUndo((u) => u.slice(0, -1));
    put(last);
    save(last);
  }, [undo, put, save]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !(e.target as HTMLElement).closest?.('input, textarea')) {
        e.preventDefault();
        back();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [back]);

  const tiles = placed(columns);
  const order = [...tiles].sort((a, b) => a.above - b.above).map((t) => t.design.id);
  const opening = play.run > 0;
  const landing = drag && tiles.find((t) => t.design.id === drag.id);

  return (
    <>
      <SigninFrame
        key={play.run}
        opening={opening}
        write={opening}
        wall={
          tiles.length > 0 && (
            <div ref={wall} className={`no-scrollbar overflow-y-auto overflow-x-hidden overscroll-contain ${WALL_FRAME}`}>
              <div ref={canvas} className="relative" style={{ '--col': columnWidth(columns.length) } as CSSProperties}>
                {landing && (
                  <div className="absolute rounded-tile bg-black/[0.04] shadow-[inset_0_0_0_1px_rgb(var(--tint)/0.08)]" style={{ ...slot(landing), aspectRatio: landing.design.aspect }} />
                )}
                {/* In a fixed order, so a video keeps playing when its design changes place. */}
                {[...tiles]
                  .sort((a, b) => (a.design.id < b.design.id ? -1 : 1))
                  .map((t) => {
                    const { id, title } = t.design;
                    const held = drag?.id === id;
                    return (
                      <div
                        key={id}
                        role="button"
                        tabIndex={0}
                        aria-label={`${title}. Column ${t.column + 1}, place ${t.row + 1}. Arrow keys move it.`}
                        onPointerDown={(e) => pickUp(e, id)}
                        onKeyDown={(e) => onTileKey(e, t.column, t.row, id)}
                        onContextMenu={(e) => grab.current && e.preventDefault()}
                        className={`absolute select-none rounded-tile focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/50 [-webkit-touch-callout:none] ${
                          held
                            ? 'z-10 cursor-grabbing shadow-[0_1px_2px_rgba(0,0,0,0.04),0_14px_36px_-14px_rgba(0,0,0,0.22)]'
                            : 'cursor-grab transition-[left,top] duration-[260ms] ease-[cubic-bezier(0.645,0.045,0.355,1)] motion-reduce:transition-none'
                        }`}
                        style={held ? { left: drag.x, top: drag.y, width: 'var(--col)' } : slot(t)}
                      >
                        <WallTile design={t.design} turn={opening ? OPENING.firstDesign + order.indexOf(id) * OPENING.between : 0} origin={play.at} />
                      </div>
                    );
                  })}
                {/* Room to scroll the last designs clear of the fade. */}
                {columns.map((c, i) => (
                  <div key={i} aria-hidden className="pointer-events-none absolute w-px" style={{ top: 0, height: `calc(var(--col) * ${c.reduce((h, d) => h + 1 / d.aspect, 0)} + ${c.length * GAP}px + 14dvh)` }} />
                ))}
              </div>
            </div>
          )
        }
      >
        {/* The form as visitors see it, but nothing to fill in or send. */}
        <div {...{ inert: true }}>
          <PasswordForm next="/" />
        </div>
      </SigninFrame>

      <div className="fixed bottom-4 left-1/2 z-30 flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-1 rounded-[10px] border border-hairline bg-off-white/95 p-1 text-[14px] leading-[1.4] text-ink shadow-[0_1px_2px_rgba(0,0,0,0.04),0_14px_36px_-14px_rgba(0,0,0,0.22)] backdrop-blur-md lg:bottom-auto lg:left-auto lg:right-3 lg:top-3 lg:translate-x-0">
        {tiles.length ? (
          <>
            <span role="status" className="whitespace-nowrap px-2 text-muted">
              {label ?? 'Drag to arrange'}
            </span>
            <button type="button" className={quiet} onClick={back} disabled={!undo.length} title="Undo  ⌘z">
              Undo
            </button>
            <button type="button" className={quiet} onClick={() => setPlay((p) => ({ run: p.run + 1, at: performance.now() }))} title="Play the opening again">
              Replay
            </button>
          </>
        ) : (
          <span className="px-2 text-muted">No designs yet. Add them from an item’s ··· menu.</span>
        )}
        <Link href="/" className={quiet}>
          Done
        </Link>
      </div>
    </>
  );
}

/** Saves the newest arrangement, one request at a time, shortly after it settles. */
function useSaving(initial: Columns) {
  const [label, setLabel] = useState<string | null>(null);
  const [api] = useState(() => {
    let wanted = initial;
    let stored = initial;
    let busy = false;
    let timer: number | undefined;
    const send = async () => {
      window.clearTimeout(timer);
      if (busy || wanted === stored) return;
      busy = true;
      const sending = wanted;
      const res = await fetch('/api/signin-designs', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ columns: sending.map((c) => c.map((d) => d.id)) }),
        // Leaving the page right after a move still saves it.
        keepalive: true,
      }).catch(() => null);
      busy = false;
      if (res?.ok) stored = sending;
      if (wanted !== sending) return void send();
      setLabel(res?.ok ? 'Saved' : 'Not saved');
      if (!res?.ok) toast.error('Couldn’t save the arrangement', { action: { label: 'Try again', onClick: () => void send() } });
    };
    return {
      send,
      save(next: Columns) {
        wanted = next;
        setLabel('Saving…');
        window.clearTimeout(timer);
        timer = window.setTimeout(send, 400);
      },
    };
  });
  useEffect(() => {
    const flush = () => void api.send();
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [api]);
  return { save: api.save, label };
}
