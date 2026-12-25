'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

/** g, then a letter: go to a page. Letters follow the page's name where they can. */
export const GO_KEYS: { key: string; href: string; label: string }[] = [
  { key: 'l', href: '/', label: 'Library' },
  { key: 's', href: '/resources', label: 'Resources' },
  { key: 'r', href: '/research', label: 'Research' },
  { key: 'd', href: '/dictionary', label: 'Dictionary' },
  { key: 'v', href: '/review', label: 'Review' },
  { key: 'i', href: '/ideas', label: 'Ideas' },
  { key: 'n', href: '/changelog', label: 'Changelog' },
  { key: 'c', href: '/colophon', label: 'Colophon' },
];

/** How long after g the next letter still counts. */
const WINDOW_MS = 1500;

function isTyping(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return Boolean(t?.closest?.('input, textarea, select, [contenteditable="true"]'));
}

/**
 * Site-wide "go to" keys (g then l, r, i…). Listens before the pages do, so the letter
 * after g goes here rather than to the page's own key (i would otherwise open an idea).
 * While waiting for the letter, a small card at the bottom lists where each one goes.
 */
export default function GoKeys() {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const stop = () => {
      pendingRef.current = false;
      setPending(false);
      window.clearTimeout(timer.current);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (pendingRef.current) {
        if (e.key === 'Shift') return;
        const go = GO_KEYS.find((g) => g.key === e.key.toLowerCase());
        stop();
        // Swallow the letter (and Esc) so the page doesn't act on it too.
        if (go || e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
        if (go) router.push(go.href);
        return;
      }
      if (e.key === 'g' && !e.shiftKey && !e.repeat) {
        e.preventDefault();
        e.stopImmediatePropagation();
        pendingRef.current = true;
        setPending(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(stop, WINDOW_MS);
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => {
      window.removeEventListener('keydown', onKey, { capture: true });
      window.clearTimeout(timer.current);
    };
  }, [router]);

  return (
    <AnimatePresence>
      {pending && (
        <motion.div
          role="status"
          aria-label="Go to"
          initial={{ opacity: 0, y: 6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 4, scale: 0.99, transition: { duration: DURATION.fast, ease: EASE_OUT } }}
          transition={{ duration: DURATION.standard, ease: EASE_OUT }}
          className="pointer-events-none fixed inset-x-0 bottom-5 z-[75] mx-auto flex w-max max-w-[calc(100vw-32px)] flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] border border-hairline bg-off-white/95 px-3 py-2 text-[13px] shadow-[0_1px_2px_rgba(0,0,0,0.04),0_14px_36px_-14px_rgba(0,0,0,0.22)] backdrop-blur-md"
        >
          <span className="text-muted">Go to</span>
          {GO_KEYS.map((g) => {
            const here = g.href === '/' ? pathname === '/' : pathname.startsWith(g.href);
            return (
              <span key={g.key} className={here ? 'text-muted' : 'text-ink'}>
                <kbd className="mr-1 font-sans tabular-nums text-muted">{g.key}</kbd>
                {g.label}
              </span>
            );
          })}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
