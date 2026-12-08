'use client';

import { useSyncExternalStore } from 'react';
import { THEME_KEY } from './theme-boot';

/**
 * Light or dark. Follows the system until you pick one (Shift+D, the sidebar or ⌘K);
 * the choice is saved in localStorage and applied before paint by THEME_BOOT_SCRIPT.
 */
export type Theme = 'light' | 'dark';

const listeners = new Set<() => void>();

function current(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export function setTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {}
  listeners.forEach((l) => l());
}

export function toggleTheme(): Theme {
  const next = current() === 'dark' ? 'light' : 'dark';
  setTheme(next);
  return next;
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      // Follow the system while nothing has been picked.
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onSystem = () => {
        let saved: string | null = null;
        try {
          saved = localStorage.getItem(THEME_KEY);
        } catch {}
        if (saved) return;
        document.documentElement.classList.toggle('dark', mq.matches);
        cb();
      };
      mq.addEventListener('change', onSystem);
      return () => {
        listeners.delete(cb);
        mq.removeEventListener('change', onSystem);
      };
    },
    current,
    () => 'light',
  );
}
