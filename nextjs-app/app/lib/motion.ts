/**
 * Motion tokens (from cpar-thesis). This is a tool: motion should be quick and
 * snappy — it confirms, it never performs.
 */
export const EASE_OUT: [number, number, number, number] = [0.215, 0.61, 0.355, 1];
export const EASE_IN_OUT: [number, number, number, number] = [0.645, 0.045, 0.355, 1];

export const DURATION = {
  fast: 0.15,
  standard: 0.22,
  panel: 0.26,
} as const;

/** Small "settle in" entrance: lift 6px, clear a 2px blur. */
export const ENTER = {
  initial: { opacity: 0, y: 6, filter: 'blur(2px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  exit: { opacity: 0, y: -4, filter: 'blur(2px)' },
} as const;
