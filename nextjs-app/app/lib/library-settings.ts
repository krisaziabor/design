'use client';

import { useSyncExternalStore } from 'react';
/** Where the library's view settings live in localStorage. */
export const SETTINGS_KEY = 'library:settings';

/**
 * View settings for the library: layout, titles, tile sizing.
 * Persisted in localStorage so they survive reloads; changed from the DialKit panel,
 * the ⌘K palette or single-key shortcuts. One store so all three stay in sync.
 */

export const LAYOUTS = ['masonry', 'grid', 'list', 'reel'] as const;
export const TITLE_MODES = ['hidden', 'tooltip', 'below'] as const;

export type Layout = (typeof LAYOUTS)[number];
export type TitleMode = (typeof TITLE_MODES)[number];

export type LibrarySettings = {
  layout: Layout;
  titles: TitleMode;
  /** Minimum column width for masonry and grid, px. */
  columnWidth: number;
  /** A fixed number of columns (1–3, from the number keys); 0 fits as many as columnWidth allows. */
  columns: number;
  gap: number;
  radius: number;
  /** Opacity of the hairline border on tiles, 0–0.3. */
  border: number;
  /** Reel auto-advance in seconds; 0 turns it off. */
  reelSeconds: number;
  /** Whether the DialKit panel is shown. */
  dials: boolean;
};

export const DEFAULT_SETTINGS: LibrarySettings = {
  layout: 'masonry',
  titles: 'hidden',
  columnWidth: 220,
  columns: 0,
  gap: 12,
  radius: 4,
  border: 0.07,
  reelSeconds: 6,
  // On while layouts are being explored; hide with `.` or ⌘K.
  dials: true,
};

export const LABELS = {
  layout: { masonry: 'Masonry', grid: 'Grid', list: 'List', reel: 'Recent reel' },
  titles: { hidden: 'Hidden', tooltip: 'Cursor tooltip', below: 'Below tiles' },
} as const;

let current: LibrarySettings = DEFAULT_SETTINGS;
let loaded = false;
const listeners = new Set<() => void>();

function sanitize(raw: unknown): LibrarySettings {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof LibrarySettings, unknown>>;
  const pick = <T extends string>(list: readonly T[], x: unknown, d: T): T => (list.includes(x as T) ? (x as T) : d);
  const num = (x: unknown, d: number, min: number, max: number) =>
    typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : d;
  const d = DEFAULT_SETTINGS;
  return {
    layout: pick(LAYOUTS, v.layout, d.layout),
    titles: pick(TITLE_MODES, v.titles, d.titles),
    columnWidth: num(v.columnWidth, d.columnWidth, 120, 480),
    columns: num(v.columns, d.columns, 0, 3),
    gap: num(v.gap, d.gap, 0, 40),
    radius: num(v.radius, d.radius, 0, 20),
    border: num(v.border, d.border, 0, 0.3),
    reelSeconds: num(v.reelSeconds, d.reelSeconds, 0, 20),
    dials: typeof v.dials === 'boolean' ? v.dials : d.dials,
  };
}

function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try {
    current = sanitize(JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'));
  } catch {
    current = DEFAULT_SETTINGS;
  }
}

export function getSettings(): LibrarySettings {
  load();
  return current;
}

export function setSettings(patch: Partial<LibrarySettings>) {
  load();
  const next = sanitize({ ...current, ...patch });
  if ((Object.keys(next) as (keyof LibrarySettings)[]).every((k) => next[k] === current[k])) return;
  current = next;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(current));
  } catch {}
  listeners.forEach((l) => l());
}

export function cycleSetting<K extends 'layout' | 'titles'>(key: K) {
  const lists = { layout: LAYOUTS, titles: TITLE_MODES } as const;
  const list = lists[key] as readonly string[];
  const s = getSettings();
  const next = list[(list.indexOf(s[key]) + 1) % list.length];
  setSettings({ [key]: next } as Partial<LibrarySettings>);
  return next as LibrarySettings[K];
}

function subscribe(l: () => void) {
  listeners.add(l);
  // Another tab changed settings.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== SETTINGS_KEY) return;
    loaded = false;
    load();
    l();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener('storage', onStorage);
  };
}

export function useLibrarySettings(): LibrarySettings {
  return useSyncExternalStore(subscribe, getSettings, () => DEFAULT_SETTINGS);
}
