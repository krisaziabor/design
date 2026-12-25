'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

export const SHORTCUTS: { group: string; keys: [string, string][] }[] = [
  {
    group: 'Navigate',
    keys: [
      ['j  k', 'Next / previous item'],
      ['↵  o', 'Open item'],
      ['esc', 'Close / clear'],
      ['/', 'Search'],
      ['⌘ ↵', 'Ask Claude (in search)'],
      ['[', 'Sidebar'],
      ['g  l s r d v i n c', 'Go to Library, Resources, Research, Dictionary, Review, Ideas, Changelog, Colophon'],
      ['← →', 'Step the recent reel'],
    ],
  },
  {
    group: 'Act on item',
    keys: [
      ['c', 'Copy image as PNG'],
      ['⇧ c', 'Copy link'],
      ['p', 'Pin / unpin'],
      ['f', 'Go further: research from it'],
      ['a', 'Add to library (or paste / drop anywhere)'],
    ],
  },
  {
    group: 'Item open',
    keys: [
      ['↵', 'Full page'],
      ['o', 'Open source'],
      ['e', 'Edit title and filing'],
      ['n', 'Add a note'],
      ['space  m', 'Video: play / pause, mute'],
      ['j  k', 'Previous / next in this view'],
    ],
  },
  {
    group: 'View',
    keys: [
      ['⌘ k', 'Command menu'],
      ['v', 'Cycle layout'],
      ['1 2 3', 'One, two or three columns'],
      ['0', 'Columns fit the window'],
      ['s', 'Shuffle / back to the usual order'],
      ['⇧ s', 'Shuffle again'],
      ['⇧D', 'Dark or light mode'],
      ['i', 'Leave an idea'],
      ['t', 'Cycle titles'],
      ...(process.env.NODE_ENV === 'development' ? ([['.', 'Layout dials']] as [string, string][]) : []),
      ['?', 'This list'],
    ],
  },
];

export default function ShortcutsHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="help-scrim"
            className="fixed inset-0 z-[70] bg-shade/[0.12]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            onClick={onClose}
          />
          <motion.div
            key="help"
            className="pointer-events-none fixed inset-x-0 top-[12vh] z-[71] flex justify-center px-3"
            initial={{ opacity: 0, scale: 0.98, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.1 } }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          >
            <div
              role="dialog"
              aria-label="Keyboard shortcuts"
              className="pointer-events-auto w-full max-w-[520px] rounded-[6px] border border-hairline bg-off-white p-5 text-[14px] leading-[1.4] text-ink shadow-[0_24px_60px_-20px_rgba(0,0,0,0.3)]"
            >
              <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
                {SHORTCUTS.map((g) => (
                  <div key={g.group}>
                    <p className="mb-1.5 font-content italic text-muted">{g.group}</p>
                    <dl className="flex flex-col gap-1">
                      {g.keys.map(([k, label]) => (
                        <div key={k} className="flex items-baseline justify-between gap-4">
                          <dt>{label}</dt>
                          <dd className="whitespace-pre tabular-nums text-muted">{k}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
