/**
 * The look of the bottom-right dock: the research pill and composer, and the idea card.
 * Hairline edge, page-colored glass, a soft long shadow.
 */
export const DOCK_CARD =
  'rounded-[10px] border border-hairline bg-off-white/95 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_14px_36px_-14px_rgba(0,0,0,0.22)] backdrop-blur-md';

/** Entrance for dock cards: rise from the corner. */
export const DOCK_MOTION = {
  initial: { opacity: 0, y: 8, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 6, scale: 0.98 },
  style: { transformOrigin: 'bottom right' },
} as const;

/** A small toggle pill (sources, idea kinds). */
export const dockPill = (on: boolean) =>
  `flex h-7 items-center gap-1.5 rounded-full px-2.5 transition-colors duration-150 ease-out ${on ? 'bg-off-white-dark text-ink' : 'text-muted hover:text-ink'}`;
