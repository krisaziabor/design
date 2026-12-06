'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import ElementDetailPanel from '@/app/components/ElementDetailPanel';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

type SelectedFilter = React.ComponentProps<typeof ElementDetailPanel>['selectedFilter'];

/**
 * Detail-view experiments that float over the grid instead of pushing it aside:
 *  - sheet:   peeks up from the bottom; the grid stays visible and scrollable above it.
 *  - overlay: a large drawer over a scrim; clicking anywhere outside dismisses it.
 */
export default function DetailFloating({
  mode,
  previewId,
  selectedFilter,
  onClose,
  onSelect,
  filing,
}: {
  mode: 'sheet' | 'overlay';
  previewId: string | null;
  selectedFilter: SelectedFilter;
  onClose: () => void;
  onSelect: (id: string) => void;
  filing?: React.ReactNode;
}) {
  const sheet = mode === 'sheet';
  return (
    <AnimatePresence>
      {previewId && (
        <>
          {!sheet && (
            <motion.div
              key="scrim"
              className="fixed inset-0 z-40 bg-black/[0.18]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: DURATION.fast, ease: EASE_OUT }}
              onClick={onClose}
            />
          )}
          <motion.div
            key={`detail-${mode}`}
            role="dialog"
            aria-label="Item details"
            className={
              sheet
                ? 'fixed inset-x-3 bottom-0 z-40 mx-auto h-[56vh] max-w-[1040px] overflow-hidden rounded-t-[8px] border border-b-0 border-hairline bg-off-white shadow-[0_-12px_40px_-16px_rgba(0,0,0,0.18)]'
                : 'fixed inset-x-3 md:inset-x-[6vw] top-[6vh] bottom-0 z-50 mx-auto max-w-[1200px] overflow-hidden rounded-t-[8px] border border-b-0 border-hairline bg-off-white shadow-[0_-20px_60px_-20px_rgba(0,0,0,0.25)]'
            }
            initial={{ y: sheet ? '40%' : 48, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: sheet ? '40%' : 32, opacity: 0, transition: { duration: DURATION.fast, ease: EASE_OUT } }}
            transition={{ duration: DURATION.panel, ease: EASE_OUT }}
          >
            {/* Grabber, purely visual: Esc or Collapse closes. */}
            <div className="flex justify-center pt-2 pb-1" aria-hidden>
              <span className="h-1 w-9 rounded-full bg-black/[0.12]" />
            </div>
            <div className="h-[calc(100%-14px)]">
              <ElementDetailPanel
                elementId={previewId}
                selectedFilter={selectedFilter}
                onCollapse={onClose}
                onSelectElement={onSelect}
                filing={filing}
                fill
              />
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
