import React from 'react';

/**
 * A footnote's number on a picture: the same number follows the words that lead to it. It
 * turns solid while either one is pointed at. In the text it's drawn by `.footnote` in
 * globals.css, so the words can be edited without it getting in the way.
 */
export function FootnoteNumber({ n, lit }: { n: number; lit?: boolean }) {
  return (
    <span
      className={`flex h-5 min-w-5 items-center justify-center rounded-full border px-1 font-sans text-[11px] leading-none tabular-nums backdrop-blur-sm transition-colors duration-150 ease-out ${
        lit ? 'border-transparent bg-ink text-off-white' : 'border-black/[0.08] bg-off-white/90 text-ink'
      }`}
    >
      {n}
    </span>
  );
}
