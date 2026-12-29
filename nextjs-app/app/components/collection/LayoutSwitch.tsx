'use client';

import React from 'react';
import { COLLECTION_LAYOUT_LABELS, COLLECTION_LAYOUTS, type CollectionLayout } from '@/app/lib/collection-page';

const WHAT: Record<CollectionLayout, string> = {
  together: 'Designs, then resources in a list under them',
  tabs: 'Designs or resources, one at a time',
  mixed: 'Everything in one grid, newest first',
};

/** How collections place designs and resources. One choice for every collection, and for what visitors see. */
export default function LayoutSwitch({ value, onChange }: { value: CollectionLayout; onChange: (next: CollectionLayout) => void }) {
  return (
    <div role="radiogroup" aria-label="How designs and resources are placed" className="flex items-center gap-3">
      {COLLECTION_LAYOUTS.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={value === l}
          title={WHAT[l]}
          onClick={() => onChange(l)}
          className={`h-7 transition-colors duration-150 ease-out ${value === l ? 'text-ink' : 'text-muted hover:text-ink'}`}
        >
          {COLLECTION_LAYOUT_LABELS[l]}
        </button>
      ))}
    </div>
  );
}
