'use client';

import { useEffect, useState } from 'react';
import { DialRoot, DialStore, useDialKit } from 'dialkit';
import 'dialkit/styles.css';
import {
  DETAIL_MODES,
  FONTS,
  LABELS,
  LAYOUTS,
  TITLE_MODES,
  getSettings,
  setSettings,
  useLibrarySettings,
  type LibrarySettings,
} from '@/app/lib/library-settings';

const PANEL_NAME = 'Library';

const opts = <T extends string>(list: readonly T[], labels: Record<T, string>) =>
  list.map((value) => ({ value, label: labels[value] }));

/**
 * DialKit panel for layout experiments. The settings store stays the source of truth:
 * dial changes are written into it, and changes made elsewhere (⌘K, shortcuts) are
 * pushed back into the dials. Loaded lazily, only while the dials are shown.
 */
export default function LibraryDials() {
  // Built once from the saved settings so the dials open where you left them.
  const [config] = useState(() => {
    const s = getSettings();
    return {
      layout: { type: 'select' as const, options: opts(LAYOUTS, LABELS.layout), default: s.layout },
      font: { type: 'select' as const, options: opts(FONTS, LABELS.font), default: s.font },
      titles: { type: 'select' as const, options: opts(TITLE_MODES, LABELS.titles), default: s.titles },
      detail: { type: 'select' as const, options: opts(DETAIL_MODES, LABELS.detail), default: s.detail },
      tiles: {
        columnWidth: [s.columnWidth, 120, 480, 10] as [number, number, number, number],
        gap: [s.gap, 0, 40, 1] as [number, number, number, number],
        radius: [s.radius, 0, 20, 1] as [number, number, number, number],
        border: [s.border, 0, 0.3, 0.01] as [number, number, number, number],
      },
      reel: {
        reelSeconds: [s.reelSeconds, 0, 20, 1] as [number, number, number, number],
      },
      reset: { type: 'action' as const, label: 'Reset to defaults' },
    };
  });

  const values = useDialKit(PANEL_NAME, config, {
    onAction: (action) => {
      if (action === 'reset') {
        setSettings({
          layout: 'masonry',
          font: 'hybrid',
          titles: 'hidden',
          detail: 'panel',
          columnWidth: 220,
          gap: 12,
          radius: 4,
          border: 0.07,
          reelSeconds: 6,
        });
      }
    },
  });

  // Dials → store.
  const { layout, font, titles, detail } = values;
  const { columnWidth, gap, radius, border } = values.tiles;
  const { reelSeconds } = values.reel;
  useEffect(() => {
    setSettings({
      layout,
      font,
      titles,
      detail,
      columnWidth,
      gap,
      radius,
      border,
      reelSeconds,
    } as Partial<LibrarySettings>);
  }, [layout, font, titles, detail, columnWidth, gap, radius, border, reelSeconds]);

  // Store → dials (⌘K or a shortcut changed something while the panel is open).
  const settings = useLibrarySettings();
  useEffect(() => {
    const panel = DialStore.getPanels().find((p) => p.name === PANEL_NAME);
    if (!panel) return;
    const want: Record<string, string | number> = {
      layout: settings.layout,
      font: settings.font,
      titles: settings.titles,
      detail: settings.detail,
      'tiles.columnWidth': settings.columnWidth,
      'tiles.gap': settings.gap,
      'tiles.radius': settings.radius,
      'tiles.border': settings.border,
      'reel.reelSeconds': settings.reelSeconds,
    };
    for (const [path, v] of Object.entries(want)) {
      if (DialStore.getValue(panel.id, path) !== v) DialStore.updateValue(panel.id, path, v);
    }
  }, [settings]);

  return <DialRoot position="bottom-left" productionEnabled theme="light" />;
}
