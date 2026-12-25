'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

/** Puts the library in random order; while it is, the same spot puts it back. */
export default function ShuffleButton({ shuffled, onPrepare, onClick }: { shuffled: boolean; onPrepare: () => void; onClick: () => void }) {
  return (
    <button
      type="button"
      onPointerEnter={onPrepare}
      onFocus={onPrepare}
      onClick={onClick}
      aria-label={shuffled ? 'Back to the usual order' : 'Shuffle'}
      title={shuffled ? 'Back to the usual order  s' : 'Shuffle  s'}
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-box border transition-colors duration-150 ease-out hover:border-black/[0.16] hover:text-ink ${
        shuffled ? 'border-black/[0.16] text-ink' : 'border-black/[0.08] text-muted'
      }`}
    >
      <AnimatePresence initial={false}>
        <motion.span
          key={shuffled ? 'revert' : 'shuffle'}
          className="[grid-area:1/1]"
          initial={{ opacity: 0, scale: 0.8, filter: 'blur(2px)' }}
          animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
          exit={{ opacity: 0, scale: 0.8, filter: 'blur(2px)' }}
          transition={{ duration: DURATION.standard, ease: EASE_OUT }}
        >
          {shuffled ? <RevertIcon /> : <ShuffleIcon />}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

const icon = { width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', stroke: 'currentColor', strokeWidth: 1.1, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

function ShuffleIcon() {
  return (
    <svg {...icon}>
      <path d="M1.5 4h1.6c.9 0 1.7.4 2.2 1.1l2.9 3.8c.5.7 1.3 1.1 2.2 1.1h2.1" />
      <path d="M1.5 10h1.6c.9 0 1.7-.4 2.2-1.1l.5-.7M7.7 5.8l.5-.7C8.7 4.4 9.5 4 10.4 4h2.1" />
      <path d="M10.9 2.3 12.6 4l-1.7 1.7M10.9 8.3l1.7 1.7-1.7 1.7" />
    </svg>
  );
}

function RevertIcon() {
  return (
    <svg {...icon}>
      <path d="M2 2.2v3h3" />
      <path d="M2.3 5.2A5 5 0 1 1 2 7.5" />
    </svg>
  );
}
