'use client';

import React from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import type { LibraryCollection, LibraryTypeDef } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import Dictionary from './Dictionary';

/** The Dictionary as a peek: a large drawer over the library, dismissed by clicking away or Esc. */
export default function DictionaryPeek({
  open,
  onClose,
  types,
  collections,
  onPickType,
}: {
  open: boolean;
  onClose: () => void;
  types: LibraryTypeDef[];
  collections: LibraryCollection[];
  onPickType: (slug: string) => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="dict-scrim"
            className="fixed inset-0 z-[66] bg-shade/[0.18]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            onClick={onClose}
          />
          <motion.div
            key="dict"
            role="dialog"
            aria-label="Dictionary"
            className="fixed inset-x-3 md:inset-x-[6vw] top-[6vh] bottom-0 z-[67] mx-auto max-w-[1100px] overflow-hidden rounded-t-[8px] border border-b-0 border-hairline bg-off-white shadow-[0_-20px_60px_-20px_rgba(0,0,0,0.25)]"
            initial={{ y: 48, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 32, opacity: 0, transition: { duration: DURATION.fast, ease: EASE_OUT } }}
            transition={{ duration: DURATION.panel, ease: EASE_OUT }}
          >
            <div className="flex h-12 items-center justify-between border-b border-hairline px-5 text-[14px]">
              <span className="font-content italic text-muted">Dictionary</span>
              <div className="flex items-center gap-4">
                <Link href="/dictionary" className="text-muted hover:text-ink transition-colors duration-150 ease-out">
                  Open full page ↗
                </Link>
                <button type="button" onClick={onClose} className="text-muted hover:text-ink transition-colors duration-150 ease-out">
                  Close
                </button>
              </div>
            </div>
            <div className="h-[calc(100%-48px)] overflow-y-auto px-5 py-6 md:px-8">
              <Dictionary types={types} collections={collections} onPickType={onPickType} />
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
