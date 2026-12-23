/** The owner’s signature: a slashed K that runs into a wave, underlined. Strokes are in the order a hand would write it. Times are in ms. */
const STROKES = [
  { d: 'M3 103C26.3 69.7 49.7 36.3 73 3', at: 250, ms: 240 },
  { d: 'M77 13C62.3 27.7 31.1 46.4 33 57C34.6 65.9 62.2 76 73 75C81.1 74.2 87.1 60.5 93 61C98.3 61.5 102.2 74.8 107 75C111.6 75.2 116.3 63 121 63C125.7 63 130.2 74.8 135 75C139.6 75.2 144.3 65.1 149 65C153.6 64.9 156.1 72.1 163 74C177.1 77.8 209.7 72 233 71', at: 540, ms: 490 },
  { d: 'M63 93C106.3 90.3 149.7 87.7 193 85', at: 1080, ms: 260 },
];

/** Writes itself once when `write` is set. Otherwise, and with reduced motion, it is simply there. */
export function Signature({ write, className }: { write: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 236 106"
      role="img"
      aria-label="Kris Aziabor"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {STROKES.map((s) => (
        <path
          key={s.at}
          d={s.d}
          pathLength={1}
          className={write ? 'animate-pen' : undefined}
          style={write ? { animationDelay: `${s.at}ms`, animationDuration: `${s.ms}ms` } : undefined}
        />
      ))}
    </svg>
  );
}
