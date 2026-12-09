'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

/**
 * A small labelled on/off switch, e.g. “Add another” in the add tray and the idea card.
 * The knob slides; the track fills with ink when on.
 */
export default function Switch({
  checked,
  onChange,
  label,
  title,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      title={title}
      onClick={() => onChange(!checked)}
      className={`group -mx-1 flex h-7 shrink-0 items-center gap-2 rounded-box px-1 outline-none transition-colors duration-150 ease-out focus-visible:bg-black/[0.05] ${
        checked ? 'text-ink' : 'text-muted hover:text-ink'
      }`}
    >
      <span
        aria-hidden
        className={`relative flex h-[16px] w-[26px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-150 ease-out ${
          checked ? 'justify-end bg-ink' : 'justify-start bg-black/[0.12] group-hover:bg-black/[0.18]'
        }`}
      >
        <motion.span
          layout
          transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          className={`block h-[12px] w-[12px] rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.2)] ${checked ? 'bg-off-white' : 'bg-white'}`}
        />
      </span>
      {label}
    </button>
  );
}

/** A remembered on/off choice (in localStorage), e.g. whether “Add another” is on. */
export function usePersistentFlag(key: string, initial = false) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    try {
      const v = localStorage.getItem(key);
      if (v !== null) setValue(v === '1');
    } catch {}
  }, [key]);
  const set = useCallback(
    (next: boolean) => {
      setValue(next);
      try {
        localStorage.setItem(key, next ? '1' : '0');
      } catch {}
    },
    [key],
  );
  return [value, set] as const;
}
