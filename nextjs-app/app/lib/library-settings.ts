'use client';

import { useSyncExternalStore } from 'react';
import { DEFAULT_FONT, FONT_VERSION, SETTINGS_KEY } from './library-settings-boot';

/**
 * View settings for the library: layout experiments, type, titles, detail view.
 * Persisted in localStorage so they survive reloads; changed from the DialKit panel,
 * the ⌘K palette or single-key shortcuts. One store so all three stay in sync.
 */

export const LAYOUTS = ['masonry', 'grid', 'list', 'reel'] as const;
export const TITLE_MODES = ['hidden', 'tooltip', 'below'] as const;
export const DETAIL_MODES = ['panel', 'sheet', 'overlay'] as const;
export const FONTS = ['serif', 'sans', 'hybrid'] as const;

export type Layout = (typeof LAYOUTS)[number];
export type TitleMode = (typeof TITLE_MODES)[number];
export type DetailMode = (typeof DETAIL_MODES)[number];
export type FontMode = (typeof FONTS)[number];

export type LibrarySettings = {
  layout: Layout;
  titles: TitleMode;
  detail: DetailMode;
  font: FontMode;
  /** Minimum column width for masonry and grid, px. */
  columnWidth: number;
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
  detail: 'panel',
  font: DEFAULT_FONT,
  columnWidth: 220,
  gap: 12,
  radius: 4,
  border: 0.07,
  reelSeconds: 6,
  // On while layouts are being explored; hide with `.` or ⌘K.
  dials: true,
};

export { SETTINGS_KEY };

export const LABELS = {
  layout: { masonry: 'Masonry', grid: 'Grid', list: 'List', reel: 'Recent reel' },
  titles: { hidden: 'Hidden', tooltip: 'Cursor tooltip', below: 'Below tiles' },
  detail: { panel: 'Side panel', sheet: 'Bottom sheet', overlay: 'Overlay drawer' },
  font: { serif: 'Lector', sans: 'Die Grotesk', hybrid: 'Hybrid' },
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
    detail: pick(DETAIL_MODES, v.detail, d.detail),
    // A font saved before the current default was introduced is dropped once.
    font: (v as { fontV?: unknown }).fontV === FONT_VERSION ? pick(FONTS, v.font, d.font) : d.font,
    columnWidth: num(v.columnWidth, d.columnWidth, 120, 480),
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

function applyToDocument(s: LibrarySettings) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.font = s.font;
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
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...current, fontV: FONT_VERSION }));
  } catch {}
  applyToDocument(current);
  listeners.forEach((l) => l());
}

export function cycleSetting<K extends 'layout' | 'titles' | 'detail' | 'font'>(key: K) {
  const lists = { layout: LAYOUTS, titles: TITLE_MODES, detail: DETAIL_MODES, font: FONTS } as const;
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
    applyToDocument(current);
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
