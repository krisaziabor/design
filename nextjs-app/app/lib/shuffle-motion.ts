import type { LibraryItem } from './library-types';
import { EASE_IN_OUT } from './motion';

/**
 * The wall rearranging itself. Only what's on screen moves: with a thousand items, nearly
 * everything on screen is replaced, and sending each to its real place would just be a blur.
 * So each picture glides to another spot in view and turns into the one that belongs there.
 * A picture that's on screen before and after simply goes to its new place.
 */
const MOVE_MS = 620;
/** They don't all leave at once. */
const STAGGER_MS = 110;
const FADE_MS = 150;
/** How long to wait for the new pictures before moving anyway. */
const WAIT_MS = 300;

type Tile = { id: string; el: HTMLElement; rect: DOMRect };
export type Before = { tiles: { id: string; rect: DOMRect; ghost: HTMLElement }[] };

const tilesIn = (scroller: HTMLElement): Tile[] => {
  const area = scroller.getBoundingClientRect();
  return [...scroller.querySelectorAll<HTMLElement>('[data-item-id]')]
    .map((el) => ({ id: el.dataset.itemId!, el, rect: el.getBoundingClientRect() }))
    .filter(({ rect }) => rect.height > 0 && rect.bottom > area.top && rect.top < area.bottom);
};

/** A still copy of a tile, to carry the old picture along. */
function ghostOf({ el, rect }: Tile) {
  const g = el.cloneNode(true) as HTMLElement;
  g.removeAttribute('data-item-id');
  g.classList.remove('animate-tile-in');
  g.querySelectorAll('video').forEach((v) => v.remove());
  g.querySelectorAll('img').forEach((img) => {
    img.loading = 'eager';
    img.decoding = 'sync';
  });
  Object.assign(g.style, { position: 'absolute', left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, margin: '0', animation: 'none', contentVisibility: 'visible' });
  return g;
}

/** Load the pictures about to come into view, but never hold the shuffle up for long. */
export function warm(items: LibraryItem[], width: number, srcSetOf: (it: LibraryItem) => string | undefined) {
  const all = items.map((it) => {
    if (!it.thumb) return null;
    const img = new Image();
    const set = srcSetOf(it);
    if (set) {
      img.sizes = `${Math.ceil(width)}px`;
      img.srcset = set;
    }
    img.src = it.thumb;
    return img.decode().catch(() => {});
  });
  return Promise.race([Promise.all(all), new Promise((r) => setTimeout(r, WAIT_MS))]);
}

let stop: (() => void) | null = null;

/** Call before the order changes. */
export function lift(scroller: HTMLElement): Before {
  const tiles = tilesIn(scroller).map((t) => ({ id: t.id, rect: t.rect, ghost: ghostOf(t) }));
  stop?.();
  // Off-screen tiles skip their layout; the new ones have to be measured before they're drawn.
  scroller.dataset.shuffling = '';
  return { tiles };
}

/** Call once the new order is in the page, before it's painted. */
export function settle(before: Before, scroller: HTMLElement, layer: HTMLElement) {
  scroller.scrollTop = 0;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const now = tilesIn(scroller);
  const was = new Map(before.tiles.map((t) => [t.id, t]));
  const running: Animation[] = [];
  const easing = `cubic-bezier(${EASE_IN_OUT.join(',')})`;

  const by = (from: DOMRect, to: DOMRect) =>
    `translate(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.top + from.height / 2 - to.top - to.height / 2}px)`;
  const move = (el: HTMLElement, from: string, to: string, delay: number) =>
    !still && running.push(el.animate({ transform: [from, to] }, { duration: MOVE_MS, delay, easing, fill: 'both' }));
  const fade = (el: HTMLElement, from: number, to: number, delay: number, start: number, length: number) =>
    running.push(el.animate({ opacity: [from, to] }, still ? { duration: FADE_MS, fill: 'both' } : { duration: MOVE_MS * length, delay: delay + MOVE_MS * start, fill: 'both' }));

  const arriving = now.filter((t) => !was.has(t.id));
  const here = new Set(now.map((t) => t.id));
  for (const t of now) {
    const old = was.get(t.id);
    if (old) move(t.el, by(old.rect, t.rect), 'none', Math.random() * STAGGER_MS);
  }
  const leaving = before.tiles.filter((t) => !here.has(t.id));
  // Any pairing will do, as long as it isn't top left to top left.
  for (let i = arriving.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arriving[i], arriving[j]] = [arriving[j], arriving[i]];
  }
  const count = Math.max(arriving.length, leaving.length);
  for (let i = 0; i < count; i++) {
    const delay = Math.random() * STAGGER_MS;
    const to = arriving[i];
    const from = leaving[i];
    // More of one than the other: the extra ones share a path with someone else.
    const start = (from ?? leaving[i % (leaving.length || 1)] ?? before.tiles[0])?.rect;
    const end = (to ?? arriving[i % (arriving.length || 1)] ?? now[0])?.rect;
    if (to) {
      if (start) move(to.el, by(start, to.rect), 'none', delay);
      fade(to.el, 0, 1, delay, 0.2, 0.3);
    }
    if (from) {
      layer.append(from.ghost);
      if (end) move(from.ghost, 'none', by(end, from.rect), delay);
      fade(from.ghost, 1, 0, delay, 0.4, 0.35);
    }
  }

  const done = () => {
    if (stop !== done) return;
    stop = null;
    running.forEach((a) => a.cancel());
    layer.replaceChildren();
    delete scroller.dataset.shuffling;
  };
  stop = done;
  Promise.all(running.map((a) => a.finished)).then(done, () => {});
}
