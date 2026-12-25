'use client';

import { useRef, useState } from 'react';

/** The owner’s signature: a slashed K that runs into a wave, underlined. Strokes are in the order a hand would write it. Times are in ms. */
const STROKES = [
  { d: 'M3 103C26.3 69.7 49.7 36.3 73 3', at: 250, ms: 240 },
  { d: 'M77 13C62.3 27.7 31.1 46.4 33 57C34.6 65.9 62.2 76 73 75C81.1 74.2 87.1 60.5 93 61C98.3 61.5 102.2 74.8 107 75C111.6 75.2 116.3 63 121 63C125.7 63 130.2 74.8 135 75C139.6 75.2 144.3 65.1 149 65C153.6 64.9 156.1 72.1 163 74C177.1 77.8 209.7 72 233 71', at: 540, ms: 490 },
  { d: 'M63 93C106.3 90.3 149.7 87.7 193 85', at: 1080, ms: 260 },
];

/**
 * Writes itself once when `write` is set, and again each time it's pointed at. Otherwise,
 * and with reduced motion, it is simply there.
 */
export function Signature({
  write,
  wait = 0,
  weight = 2.8,
  className = '',
}: {
  write: boolean;
  /** Holds the first writing back, in ms. */
  wait?: number;
  /** How thick the pen is, out of a drawing 236 wide. Drawn small, it needs a heavier one. */
  weight?: number;
  className?: string;
}) {
  const [run, setRun] = useState(0);
  const svg = useRef<SVGSVGElement>(null);
  const writing = write || run > 0;
  // Pointed at, there's no page load to wait for: the pen starts straight away.
  const lead = run > 0 ? STROKES[0].at : -wait;
  const again = () => {
    // Let a signature that's still being written finish.
    if (!svg.current?.getAnimations({ subtree: true }).some((a) => a.playState === 'running')) setRun((r) => r + 1);
  };
  return (
    <div className={className} onPointerEnter={again}>
      <svg
        ref={svg}
        viewBox="0 0 236 106"
        role="img"
        aria-label="Kris Aziabor"
        fill="none"
        stroke="currentColor"
        strokeWidth={weight}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="block h-auto w-full"
      >
        <g key={run}>
          {STROKES.map((s) => (
            <path
              key={s.at}
              d={s.d}
              pathLength={1}
              className={writing ? 'animate-pen' : undefined}
              style={writing ? { animationDelay: `${s.at - lead}ms`, animationDuration: `${s.ms}ms` } : undefined}
            />
          ))}
        </g>
      </svg>
    </div>
  );
}
