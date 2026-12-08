'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

/** The large card an item opens in on the Library home: over a scrim, click away to close. */
export default function ElementDetail({
  openId,
  onClose,
  children,
}: {
  openId: string | null;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence>
      {openId && (
        <>
          <motion.div
            key="scrim"
            className="fixed inset-0 z-40 bg-shade/[0.16]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            onClick={onClose}
          />
          <motion.div
            key="detail"
            role="dialog"
            aria-modal
            aria-label="Item details"
            className="fixed inset-x-2 bottom-2 top-[4vh] z-50 mx-auto max-w-[1440px] overflow-hidden rounded-[10px] border border-black/[0.08] bg-off-white shadow-[0_24px_80px_-24px_rgba(0,0,0,0.3)] md:inset-x-[3vw] md:bottom-[3vh] md:top-[3vh]"
            initial={{ y: 24, opacity: 0, scale: 0.99 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0, scale: 0.99, transition: { duration: DURATION.fast, ease: EASE_OUT } }}
            transition={{ duration: DURATION.panel, ease: EASE_OUT }}
          >
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
