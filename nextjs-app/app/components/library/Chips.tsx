'use client';

import React from 'react';
import PillOutline from '@/app/components/shell/PillOutline';

/** A row of filter pills, with the active outline sliding along it. `active` names the active pill. */
export function ChipRow({ children, active }: { children: React.ReactNode; active: string | null | undefined }) {
  return (
    <div
      className="relative flex items-center gap-1.5 overflow-x-auto no-scrollbar [mask-image:linear-gradient(to_right,black_calc(100%-32px),transparent)]"
    >
      <PillOutline active={active} />
      {children}
    </div>
  );
}

/** Filter pill: near-invisible fill, hairline border; the active outline slides between pills. */
export function Chip({
  label,
  count,
  active,
  onClick,
  group,
  title,
  dismissible,
  hoverProps,
}: {
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
  /** Kept for the row's grouping; the sliding outline belongs to the row. */
  group: string;
  title?: string;
  dismissible?: boolean;
  /** Hover/focus handlers that show the definition card. */
  hoverProps?: React.HTMLAttributes<HTMLElement>;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      {...hoverProps}
      aria-pressed={active}
      // A dismissible pill (the open collection) keeps its own outline; others share the row's sliding one.
      data-active={active && !dismissible ? 'true' : undefined}
      data-group={group}
      className={`relative shrink-0 h-7 whitespace-nowrap rounded-box px-2.5 border transition-colors duration-150 ease-out ${
        active
          ? dismissible
            ? 'border-ink/50 bg-black/[0.025] text-ink'
            : 'border-transparent text-ink'
          : 'border-black/[0.08] bg-black/[0.012] text-muted hover:border-black/[0.16] hover:text-ink'
      }`}
    >
      <span className="relative">
        {label}
        {typeof count === 'number' && (
          <span className="ml-1.5 tabular-nums text-black/30">{count}</span>
        )}
        {dismissible && <span className="ml-1.5 text-black/30">×</span>}
      </span>
    </button>
  );
}
