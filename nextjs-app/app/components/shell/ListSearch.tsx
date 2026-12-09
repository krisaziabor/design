'use client';

import React, { useEffect, useRef } from 'react';

function isTyping(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return Boolean(t?.closest?.('input, textarea, select, [contenteditable="true"]'));
}

/** Lowercase, accents dropped, so "cafe" finds "Café". */
export function fold(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Every word of the query appears somewhere in the fields (in any order). */
export function matchesQuery(query: string, fields: (string | null | undefined)[]) {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const hay = fold(fields.filter(Boolean).join('\n'));
  return terms.every((t) => hay.includes(t));
}

/**
 * The search field for a list page (Ideas, Resources): filters as you type. `/` focuses it
 * from anywhere on the page; Esc clears it, then leaves it.
 */
export default function ListSearch({
  value,
  onChange,
  placeholder = 'Search',
  className = '',
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      e.preventDefault();
      ref.current?.focus();
      ref.current?.select();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <span className={`relative flex items-center ${className}`}>
      <svg
        width="13"
        height="13"
        viewBox="0 0 14 14"
        fill="none"
        aria-hidden
        className="pointer-events-none absolute left-2 text-black/30"
      >
        <circle cx="6" cy="6" r="4.25" stroke="currentColor" strokeWidth="1.3" />
        <path d="m9.25 9.25 3 3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
      <input
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') {
            e.preventDefault();
            if (value) onChange('');
            else ref.current?.blur();
          }
        }}
        type="search"
        placeholder={placeholder}
        aria-label={placeholder}
        title="Search  /"
        spellCheck={false}
        className="h-7 w-full min-w-0 rounded-box border border-black/[0.08] bg-black/[0.012] pl-7 pr-7 text-ink transition-colors duration-150 ease-out placeholder:text-black/30 hover:border-black/[0.16] focus:border-ink/40 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            ref.current?.focus();
          }}
          aria-label="Clear search"
          className="absolute right-0.5 flex h-6 w-6 items-center justify-center rounded-[3px] text-muted transition-colors duration-150 ease-out hover:text-ink"
        >
          ×
        </button>
      )}
    </span>
  );
}
