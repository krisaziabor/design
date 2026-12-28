/**
 * How a shared research page is laid out and what it's printed on. Tuned with the DialKit
 * panel on localhost (PaperDials); these are the values everyone else gets.
 */
export type PaperSettings = {
  /** One long sheet, or a stack of pages to flip through. */
  layout: 'scroll' | 'pages';
  /** Pages: slid off the stack, or turned over like a notepad's. */
  turn: 'slide' | 'over';
  turnMs: number;
  /** Desk showing around the sheet, in px (less on a phone). */
  margin: number;
  width: number;
  /** Space inside the sheet's edge (less on a phone). */
  pad: number;
  /** Pictures across, with their notes under them: phones, and wider ones. */
  phones: number;
  screens: number;
  radius: number;
  /** All 0–1. */
  shadow: number;
  grain: number;
  fibres: number;
};

export const PAPER: PaperSettings = {
  layout: 'scroll',
  turn: 'slide',
  turnMs: 420,
  margin: 64,
  width: 920,
  pad: 56,
  phones: 3,
  screens: 2,
  radius: 2,
  shadow: 0.45,
  grain: 0.35,
  fibres: 0.2,
};

const svg = (size: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'>${body}</svg>`)}")`;

/** Fine, even tooth. Mid-grey, so it shows on light and dark paper alike. */
export const GRAIN = svg(
  240,
  `<filter id='g' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .47  0 0 0 0 .45  0 0 0 0 .42  0 0 0 1.1 -.42'/></filter><rect width='100%' height='100%' filter='url(#g)'/>`,
);

/** A few loose strands, as in handmade paper. Drawn from a fixed seed, so every sheet matches. */
export const FIBRES = (() => {
  const size = 960;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const strands = Array.from({ length: 64 }, () => {
    const len = 8 + rnd() ** 2 * 46;
    const angle = rnd() * Math.PI * 2;
    // Kept clear of the edges, so no strand is cut where the tile repeats.
    const x = 70 + rnd() * (size - 140);
    const y = 70 + rnd() * (size - 140);
    const bend = () => (rnd() - 0.5) * len * 0.7;
    const [dx, dy] = [Math.cos(angle) * len, Math.sin(angle) * len];
    const f = (n: number) => n.toFixed(1);
    return `<path d='M${f(x)} ${f(y)}q${f(dx / 2 + bend())} ${f(dy / 2 + bend())} ${f(dx)} ${f(dy)}' stroke-width='${(0.4 + rnd() * 0.6).toFixed(2)}' opacity='${(0.25 + rnd() * 0.55).toFixed(2)}'/>`;
  });
  return svg(size, `<g fill='none' stroke='#8b8375' stroke-linecap='round'>${strands.join('')}</g>`);
})();
