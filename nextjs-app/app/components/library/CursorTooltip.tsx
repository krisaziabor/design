'use client';

import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

const OFFSET_X = 14;
const OFFSET_Y = 18;

/**
 * A small label that follows the pointer. Position is written straight to the DOM on
 * pointermove (no React state per frame); React only handles show/hide and the text.
 */
export default function CursorTooltip({ text, detail = null }: { text: string | null; detail?: string | null }) {
  const shown = text || detail;
  const wrapRef = useRef<HTMLDivElement>(null);
  const pos = useRef({ x: -999, y: -999 });

  useEffect(() => {
    const place = () => {
      const el = wrapRef.current;
      if (!el) return;
      const { x, y } = pos.current;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const left = x + OFFSET_X + w > window.innerWidth - 8 ? x - OFFSET_X - w : x + OFFSET_X;
      const top = y + OFFSET_Y + h > window.innerHeight - 8 ? y - OFFSET_Y - h : y + OFFSET_Y;
      el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
    };
    const onMove = (e: PointerEvent) => {
      pos.current = { x: e.clientX, y: e.clientY };
      place();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    place();
    return () => window.removeEventListener('pointermove', onMove);
  }, [text, detail]);

  return (
    <div ref={wrapRef} className="pointer-events-none fixed left-0 top-0 z-[60]" aria-hidden>
      <AnimatePresence>
        {shown && (
          <motion.div
            key="tip"
            className="max-w-[280px] font-content rounded-box border border-hairline bg-off-white/95 px-2 py-1 text-ink shadow-[0_6px_20px_-8px_rgba(0,0,0,0.2)] backdrop-blur-sm"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          >
            {text && <p className="truncate">{text}</p>}
            {/* Why a search result is here: up to three lines. */}
            {detail && <p className="line-clamp-3 italic text-muted">{detail}</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
