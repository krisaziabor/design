'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

export type MenuItem =
  | { kind?: 'item'; label: string; onSelect: () => void; checked?: boolean; hint?: string; disabled?: boolean }
  | { kind: 'divider' };

/**
 * A small popover menu in the app's own style (not the browser's select). Opens from its
 * trigger, scales in from the corner it's anchored to, closes on Escape or a click away.
 * Arrow keys move between items; Enter picks.
 */
export default function Menu({
  trigger,
  items,
  align = 'end',
  label,
  triggerClassName,
}: {
  trigger: React.ReactNode;
  items: MenuItem[];
  align?: 'start' | 'end';
  label: string;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey, true);
    requestAnimationFrame(() => {
      const first = listRef.current?.querySelector<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)[aria-checked="true"]') ??
        listRef.current?.querySelector<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)');
      first?.focus();
    });
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const move = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)') ?? []);
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === 'ArrowDown' ? (i + 1) % all.length : (i - 1 + all.length) % all.length;
    all[next]?.focus();
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={triggerClassName}
      >
        {trigger}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            ref={listRef}
            id={id}
            role="menu"
            aria-label={label}
            onKeyDown={move}
            initial={{ opacity: 0, scale: 0.97, y: -2 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: DURATION.fast * 0.7 } }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            style={{ transformOrigin: align === 'end' ? 'top right' : 'top left' }}
            className={`absolute top-[calc(100%+4px)] z-30 min-w-[180px] max-w-[280px] rounded-[10px] border border-black/[0.08] bg-surface p-1 text-[14px] leading-[1.4] shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.18)] ${
              align === 'end' ? 'right-0' : 'left-0'
            }`}
          >
            {items.map((it, i) =>
              it.kind === 'divider' ? (
                <div key={`d${i}`} className="my-1 h-px bg-hairline" role="separator" />
              ) : (
                <button
                  key={`${it.label}${i}`}
                  type="button"
                  role={it.checked === undefined ? 'menuitem' : 'menuitemradio'}
                  aria-checked={it.checked}
                  disabled={it.disabled}
                  onClick={() => {
                    setOpen(false);
                    it.onSelect();
                  }}
                  className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-ink outline-none transition-colors duration-100 ease-out hover:bg-black/[0.04] focus-visible:bg-black/[0.04] disabled:text-black/30 disabled:hover:bg-transparent"
                >
                  {items.some((x) => x.kind !== 'divider' && x.checked !== undefined) && (
                    <span className="flex w-3 shrink-0 justify-center" aria-hidden>
                      {it.checked && (
                        <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                          <path d="M2.5 6.2 5 8.5l4.5-5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate">{it.label}</span>
                  {it.hint && <span className="shrink-0 text-black/30">{it.hint}</span>}
                </button>
              ),
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
