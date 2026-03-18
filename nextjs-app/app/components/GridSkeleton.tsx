'use client';

/* ─────────────────────────────────────────────────────────
 * GRID SKELETON (Interface Craft: tunable, readable)
 *
 *  - Shown while the collection is loading.
 *  - Reuses the same grid columns/gap as the real grid.
 *  - Varying heights per card to reflect real thumbnail variety.
 *  - Softer pulse (skeleton-pulse) + stagger so motion feels alive, not harsh.
 *  - Colors from design system (gray-100/800) so skeleton matches the app.
 * ───────────────────────────────────────────────────────── */

import React from 'react';

const SKELETON_CARD_COUNT = 15;
const SKELETON_PULSE_DURATION_MS = 1400;
/** Delay (ms) per card so the pulse staggers instead of syncing */
const SKELETON_STAGGER_MS = 70;

/** Heights (px) to cycle through so the skeleton feels dynamic, not uniform */
const SKELETON_HEIGHTS = [180, 260, 320, 220, 380, 280, 240, 340, 200, 300];

export default function GridSkeleton() {
  return (
    <div
      className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 items-end"
      aria-hidden
    >
      {Array.from({ length: SKELETON_CARD_COUNT }, (_, i) => {
        const height = SKELETON_HEIGHTS[i % SKELETON_HEIGHTS.length];
        return (
          <div
            key={i}
            className="w-full rounded-none bg-gray-100 dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700/60 animate-skeleton-pulse"
            style={{
              height: `${height}px`,
              maxHeight: '420px',
              ['--skeleton-pulse-duration' as string]: `${SKELETON_PULSE_DURATION_MS}ms`,
              animationDelay: `${i * SKELETON_STAGGER_MS}ms`,
            }}
          />
        );
      })}
    </div>
  );
}
