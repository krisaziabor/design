'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { ItemKind, LibraryData } from '@/app/lib/library-types';
import { KIND_LABELS } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import {
  COLOR_MATCH,
  SEARCH_KEYS,
  colorScore,
  dateTemplate,
  filterToken,
  formatDay,
  formatMonth,
  inRange,
  norm,
  parseDateRange,
  tokenAt,
  type SearchKey,
} from '@/app/lib/search-query';
import { colorDistance, isLight, normalizeHex } from '@/app/lib/color';
import { hostOf } from './LibraryList';

type Value = { value: string; label: string; count: number; swatch?: string };
type Suggestion = { id: string; label: string; detail: string; insert: string; opensValues: boolean; swatch?: string };

const KINDS: ItemKind[] = ['image', 'video', 'link', 'gif', 'pdf'];
const MAX_ROWS = 8;

function tally<T>(list: T[], keyOf: (t: T) => string | null | undefined) {
  const m = new Map<string, number>();
  list.forEach((t) => {
    const k = keyOf(t);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  });
  return m;
}

/** Everything each filter can take, with how many items match, most-used first. */
function useValues(data: LibraryData): Record<SearchKey, Value[]> {
  return useMemo(() => {
    const byCount = (a: Value, b: Value) => b.count - a.count || a.label.localeCompare(b.label);
    const collections = data.collections.filter((c) => c.count > 0);
    const projects = collections.filter((c) => c.kind === 'project');
    const kinds = tally(data.items, (it) => it.kind);
    const creators = tally(data.items, (it) => it.creator?.handle || it.creator?.name);
    const sites = tally(data.items, (it) => hostOf(it.url));
    // Colors: ones picked in notes first, then the library's most common main colors.
    const picked = tally(data.items.flatMap((it) => it.picked), (c) => c);
    const dominant = tally(data.items, (it) => it.colors[0]);
    const colors: string[] = [];
    for (const c of [...[...picked].sort((a, b) => b[1] - a[1]).map(([c]) => c), ...[...dominant].sort((a, b) => b[1] - a[1]).map(([c]) => c)]) {
      if (colors.every((x) => colorDistance(x, c) > 20)) colors.push(c);
      if (colors.length >= 12) break;
    }
    const matching = (hex: string) => data.items.filter((it) => colorScore(it, hex) < COLOR_MATCH).length;
    return {
      project: (projects.length ? projects : collections).map((c) => ({ value: c.name, label: c.name, count: c.count })).sort(byCount),
      collection: collections.map((c) => ({ value: c.name, label: c.name, count: c.count })).sort(byCount),
      type: data.types.filter((t) => t.count > 0).map((t) => ({ value: t.slug, label: t.name, count: t.count })),
      kind: KINDS.filter((k) => kinds.get(k)).map((k) => ({ value: k, label: KIND_LABELS[k], count: kinds.get(k) ?? 0 })),
      by: [...creators].map(([v, n]) => ({ value: v, label: v, count: n })).sort(byCount),
      site: [...sites].map(([v, n]) => ({ value: v, label: v, count: n })).sort(byCount),
      color: colors.map((c) => ({ value: c, label: picked.has(c) ? `${c} · from your notes` : c, count: matching(c), swatch: c })),
      added: datePresets(data),
    };
  }, [data]);
}

/** Quick picks for `added:`, worked out from today. */
function datePresets(data: LibraryData): Value[] {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const presets = [
    { label: 'Today', value: formatDay(now) },
    { label: 'Last 7 days', value: `${formatDay(new Date(y, m, now.getDate() - 6))}..${formatDay(now)}` },
    { label: 'This month', value: formatMonth(now) },
    { label: 'Last month', value: formatMonth(new Date(y, m - 1, 1)) },
    { label: 'Last 3 months', value: `${formatMonth(new Date(y, m - 2, 1))}..${formatMonth(now)}` },
    { label: 'This year', value: String(y) },
  ];
  return presets.map((p) => {
    const range = parseDateRange(p.value)!;
    return { value: p.value, label: p.label, count: data.items.filter((it) => inRange(it.dateAdded, range)).length };
  });
}

/** Under `added:`: the format, filled in with what's typed so far, so the shape is always in view. */
function DateGuide({ value, range }: { value: string; range: ReturnType<typeof parseDateRange> }) {
  const t = dateTemplate(value);
  return (
    <li className="flex flex-col gap-0.5 px-2 pb-1.5 pt-0.5" aria-hidden>
      <span className="font-content italic text-muted">When it was saved</span>
      <span className="flex items-baseline gap-2">
        <span className="font-mono text-[12.5px] tracking-[0.02em]">
          {value.includes('..') || / to /i.test(value) ? <span className="text-ink">{value.slice(0, value.length - t.typed.length)}</span> : null}
          <span className="text-ink">{t.typed}</span>
          <span className="text-muted/70">{t.rest}</span>
        </span>
        <span className="ml-auto shrink-0 text-muted">{range ? range.label : t.typed && !t.rest ? 'Not a date' : t.looksMonth ? 'a month' : t.typed ? 'a day' : ''}</span>
      </span>
      <span className="text-muted">
        Or <span className="whitespace-nowrap font-mono text-[12.5px]">{t.looksMonth ? 'MM-DD-YYYY' : 'MM-YYYY'}</span> for{' '}
        {t.looksMonth ? 'a day' : 'a month'}. A range: <span className="whitespace-nowrap font-mono text-[12.5px]">10-2026..12-2026</span>
      </span>
    </li>
  );
}

/**
 * The Library's search box. Typing a filter (`project:`, `type:`, `kind:`, `by:`, `site:`, `color:`)
 * opens a list of what it can take; ↑ ↓ to move, ↵ or Tab to pick, esc to close.
 */
export default function SearchField({
  value,
  onChange,
  inputRef,
  data,
  onAsk,
  onClear,
  clearLabel = 'Clear search',
}: {
  value: string;
  /** × beside the words; shown while there's something to clear. */
  onClear?: () => void;
  clearLabel?: string;
  onChange: (v: string) => void;
  inputRef: React.RefObject<HTMLInputElement>;
  data: LibraryData;
  /** ⌘↵: ask Claude (smart search). */
  onAsk?: () => void;
}) {
  const values = useValues(data);
  const [focused, setFocused] = useState(false);
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  const token = tokenAt(value, Math.min(caret, value.length));
  const suggestions = useMemo<Suggestion[]>(() => {
    if (token.key === 'added') {
      const typed = token.value.trim();
      const range = typed ? parseDateRange(typed) : null;
      const rows: Suggestion[] = [];
      if (range) {
        const count = data.items.filter((it) => inRange(it.dateAdded, range)).length;
        rows.push({ id: `added:${typed}`, label: range.label, detail: count.toLocaleString(), insert: `${filterToken('added', typed)} `, opensValues: false });
      }
      for (const p of values.added) {
        if (typed && (!p.value.startsWith(typed) || p.value === typed)) continue;
        rows.push({ id: `added:${p.value}`, label: p.label, detail: p.count.toLocaleString(), insert: `${filterToken('added', p.value)} `, opensValues: false });
      }
      return rows.slice(0, MAX_ROWS);
    }
    if (token.key) {
      const v = norm(token.value);
      const list = values[token.key].filter((x) => !v || norm(x.label).includes(v) || norm(x.value).includes(v));
      // A typed hex: offer it as is, ahead of the near matches.
      const typed = token.key === 'color' ? normalizeHex(token.value) : null;
      const rows: Value[] = typed && !list.some((x) => x.value === typed) ? [{ value: typed, label: typed, count: -1, swatch: typed }, ...list] : list;
      return rows.slice(0, MAX_ROWS).map((x) => ({
        id: `${token.key}:${x.value}`,
        label: x.label,
        detail: x.count < 0 ? 'Use this' : x.count.toLocaleString(),
        insert: `${filterToken(token.key!, x.value)} `,
        opensValues: false,
        swatch: x.swatch,
      }));
    }
    const t = token.text.toLowerCase();
    if (t.includes(':') || t.startsWith('"')) return [];
    // Empty box: show every filter. Partway through a word: the filters it could start.
    if (!t && value.trim()) return [];
    return SEARCH_KEYS.filter(({ key, aliases }) => !t || key.startsWith(t) || aliases.some((a) => a.startsWith(t) && a.length > 1)).map(
      ({ key, hint }) => ({ id: key, label: `${key}:`, detail: hint, insert: `${key}:`, opensValues: true }),
    );
  }, [token.key, token.value, token.text, values, value, data.items]);

  // Under added:, the format guide shows even when nothing matches yet.
  const open = focused && !dismissed && (suggestions.length > 0 || token.key === 'added');
  const activeIndex = Math.min(active, suggestions.length - 1);

  const sync = (el: HTMLInputElement) => setCaret(el.selectionStart ?? el.value.length);

  const pick = (s: Suggestion) => {
    const next = value.slice(0, token.start) + s.insert + value.slice(token.end).replace(/^\s+/, '');
    const at = token.start + s.insert.length;
    onChange(next);
    setCaret(at);
    setActive(0);
    setDismissed(false);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(at, at);
    });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && onAsk) {
      e.preventDefault();
      e.stopPropagation();
      setDismissed(true);
      onAsk();
      return;
    }
    if (!open) return;
    if (!suggestions.length) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setDismissed(true);
      }
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      const d = e.key === 'ArrowDown' ? 1 : -1;
      setActive((activeIndex + d + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) {
      e.preventDefault();
      e.stopPropagation();
      pick(suggestions[activeIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setDismissed(true);
    }
  };

  return (
    <div className="relative flex min-w-0 flex-1 items-center">
      <label className="flex w-full min-w-0 items-center gap-2">
        <span className="sr-only">Search</span>
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            sync(e.target);
            setActive(0);
            setDismissed(false);
          }}
          onSelect={(e) => sync(e.currentTarget)}
          onFocus={(e) => {
            setFocused(true);
            sync(e.currentTarget);
          }}
          onBlur={() => setFocused(false)}
          onKeyDown={onKeyDown}
          placeholder="Search, or project: type: by:"
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          role="combobox"
          aria-expanded={open}
          aria-controls="search-suggestions"
          aria-autocomplete="list"
          aria-activedescendant={open ? `search-opt-${activeIndex}` : undefined}
          className="w-full max-w-md bg-transparent placeholder:text-muted focus:outline-none"
        />
      </label>
      {onClear && value && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            onClear();
            inputRef.current?.focus();
          }}
          className="-mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-box text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink"
          aria-label={clearLabel}
          title={`${clearLabel}  esc`}
        >
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden>
            <path d="M2 2l6 6M8 2 2 8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        </button>
      )}
      <AnimatePresence>
        {open && (
          <motion.ul
            id="search-suggestions"
            role="listbox"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            className="absolute left-0 top-[calc(100%+10px)] z-40 w-[min(320px,calc(100vw-2rem))] rounded-[10px] border border-black/[0.08] bg-surface p-1 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.18)]"
            onMouseDown={(e) => e.preventDefault()}
          >
            {token.key === 'added' ? (
              <DateGuide value={token.value} range={token.value.trim() ? parseDateRange(token.value) : null} />
            ) : (
              token.key && (
                <li className="px-2 pb-1 pt-0.5 font-content italic text-muted" aria-hidden>
                  {SEARCH_KEYS.find((k) => k.key === token.key)?.hint}
                </li>
              )
            )}
            {suggestions.map((s, i) => (
              <li
                key={s.id}
                id={`search-opt-${i}`}
                role="option"
                aria-selected={i === activeIndex}
                onMouseMove={() => i !== activeIndex && setActive(i)}
                onClick={() => pick(s)}
                className={`flex cursor-default items-baseline gap-3 rounded-[6px] px-2 py-1 touch:py-2 ${
                  i === activeIndex ? 'bg-black/[0.05] text-ink' : 'text-ink/80'
                }`}
              >
                {s.swatch && (
                  <span
                    className={`h-3.5 w-3.5 shrink-0 self-center rounded-full ${isLight(s.swatch) ? 'shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)]' : ''}`}
                    style={{ background: s.swatch }}
                    aria-hidden
                  />
                )}
                <span className="min-w-0 truncate">{s.label}</span>
                <span className={`ml-auto shrink-0 text-muted ${s.opensValues ? '' : 'tabular-nums'}`}>{s.detail}</span>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
