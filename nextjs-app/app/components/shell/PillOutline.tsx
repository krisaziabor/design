'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

type Box = { x: number; y: number; w: number; h: number };

/**
 * The outline on the active filter pill, one per row, sliding to whichever pill in its
 * row (its parent, which must be `relative`) is `[data-active="true"]`. It moves by changing
 * its real position and size, not by scaling, so its 1px border and 4px corners stay
 * exact all the way across (a shared layout animation stretches them mid-slide).
 * Put it first in the row so the pills' labels paint over it.
 */
export default function PillOutline({ active }: { active: string | null | undefined }) {
  const [box, setBox] = useState<Box | null>(null);
  const self = useRef<HTMLSpanElement>(null);
  // Whether it was showing last render: coming back from hidden, it appears in place rather than sliding in.
  const wasShown = useRef(false);
  const appear = Boolean(box) && !wasShown.current;
  wasShown.current = Boolean(box);

  useLayoutEffect(() => {
    // The row is found from here: a ref on the row isn't attached yet when this first runs.
    const root = self.current?.parentElement;
    if (!root) return;
    const measure = () => {
      const el = root.querySelector<HTMLElement>('[data-active="true"]');
      setBox((prev) => {
        if (!el) return null;
        // Exact (fractional) position within the row's scrolling content; offsetLeft rounds.
        const r = el.getBoundingClientRect();
        const o = root.getBoundingClientRect();
        const next = { x: r.left - o.left - root.clientLeft + root.scrollLeft, y: r.top - o.top - root.clientTop + root.scrollTop, w: r.width, h: r.height };
        return prev && prev.x === next.x && prev.y === next.y && prev.w === next.w && prev.h === next.h ? prev : next;
      });
    };
    measure();
    // Pills change width as fonts load and counts change.
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    root.querySelectorAll('button, a').forEach((b) => ro.observe(b));
    return () => ro.disconnect();
  }, [active]);

  return (
    <motion.span
      ref={self}
      aria-hidden
      className="pointer-events-none absolute left-0 top-0 rounded-box border border-ink/50 bg-black/[0.025]"
      initial={false}
      // Nothing active in the row: it stays where it was, hidden, and comes back from there.
      animate={box ? { x: box.x, y: box.y, width: box.w, height: box.h, opacity: 1 } : { opacity: 0 }}
      transition={
        appear
          ? { duration: 0, opacity: { duration: DURATION.fast, ease: EASE_OUT } }
          : { duration: DURATION.standard, ease: EASE_OUT }
      }
    />
  );
}
