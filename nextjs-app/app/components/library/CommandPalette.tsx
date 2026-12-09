'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

export type Command = {
  id: string;
  group: string;
  label: string;
  /** Extra words to match on. */
  keywords?: string;
  /** Shown right-aligned: a shortcut or a count. */
  hint?: string;
  checked?: boolean;
  /** Label is saved content (an item title): set in the content font. */
  content?: boolean;
  /** Keep the palette open after running (e.g. toggles you might flip a few times). */
  stay?: boolean;
  run: () => void;
};

const MAX_PER_GROUP_WHEN_SEARCHING = 8;

function matches(cmd: Command, terms: string[]) {
  const hay = `${cmd.group} ${cmd.label} ${cmd.keywords ?? ''}`.toLowerCase();
  return terms.every((t) => hay.includes(t));
}

/**
 * ⌘K: settings, filters, actions and items in one list. Groups listed in `searchOnly`
 * (the items themselves) appear only once you type.
 */
export default function CommandPalette({
  open,
  onClose,
  commands,
  searchOnly = [],
}: {
  open: boolean;
  onClose: () => void;
  commands: Command[];
  searchOnly?: string[];
}) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    } else {
      // Reset on close so the next open always starts empty.
      setQuery('');
      setActive(0);
    }
  }, [open]);

  const results = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const perGroup = new Map<string, number>();
    return commands.filter((c) => {
      if (!terms.length) return !searchOnly.includes(c.group);
      if (!matches(c, terms)) return false;
      const n = perGroup.get(c.group) ?? 0;
      if (n >= MAX_PER_GROUP_WHEN_SEARCHING) return false;
      perGroup.set(c.group, n + 1);
      return true;
    });
  }, [commands, query, searchOnly]);

  const safeActive = Math.min(active, Math.max(results.length - 1, 0));

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${safeActive}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [safeActive]);

  const run = (cmd: Command | undefined) => {
    if (!cmd) return;
    cmd.run();
    if (!cmd.stay) onClose();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(results[safeActive]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (query) setQuery('');
      else onClose();
    }
  };

  let lastGroup = '';

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="cmdk-scrim"
            className="fixed inset-0 z-[70] bg-shade/[0.12]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            onClick={onClose}
          />
          <motion.div
            key="cmdk"
            role="dialog"
            aria-label="Command menu"
            className="pointer-events-none fixed inset-x-0 top-[14vh] z-[71] flex justify-center px-3"
            initial={{ opacity: 0, scale: 0.98, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.1 } }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            onKeyDown={onKeyDown}
          >
            <div className="pointer-events-auto w-full max-w-[560px] overflow-hidden rounded-[6px] border border-hairline bg-off-white text-[14px] leading-[1.4] text-ink shadow-[0_24px_60px_-20px_rgba(0,0,0,0.3)]">
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              placeholder="Type a command or search…"
              spellCheck={false}
              autoComplete="off"
              className="w-full border-b border-hairline bg-transparent px-4 h-12 placeholder:text-muted focus:outline-none"
              role="combobox"
              aria-expanded
              aria-controls="cmdk-list"
              aria-activedescendant={results[safeActive] ? `cmdk-${results[safeActive].id}` : undefined}
            />
            <div ref={listRef} id="cmdk-list" role="listbox" className="max-h-[min(420px,60vh)] overflow-y-auto py-1.5">
              {results.length === 0 && <p className="px-4 py-6 text-center text-muted">No results</p>}
              {results.map((cmd, i) => {
                const header = cmd.group !== lastGroup ? cmd.group : null;
                lastGroup = cmd.group;
                const isActive = i === safeActive;
                return (
                  <React.Fragment key={cmd.id}>
                    {header && <p className="px-4 pt-2.5 pb-1 font-content italic text-muted">{header}</p>}
                    <button
                      id={`cmdk-${cmd.id}`}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      data-index={i}
                      onMouseMove={() => i !== safeActive && setActive(i)}
                      onClick={() => run(cmd)}
                      className={`mx-1.5 flex w-[calc(100%-12px)] items-center gap-3 rounded-box px-2.5 h-9 text-left ${
                        isActive ? 'bg-black/[0.05]' : ''
                      }`}
                    >
                      <span className="flex w-3 shrink-0 justify-center text-ink" aria-hidden>
                        {cmd.checked && (
                          // The same drawn check as the ··· menus: the type has no ✓ of its own.
                          <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                            <path d="M2.5 6.2 5 8.5l4.5-5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </span>
                      <span className={`min-w-0 flex-1 truncate ${cmd.content ? 'font-content' : ''}`}>{cmd.label}</span>
                      {cmd.hint && <span className="shrink-0 tabular-nums text-muted">{cmd.hint}</span>}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
