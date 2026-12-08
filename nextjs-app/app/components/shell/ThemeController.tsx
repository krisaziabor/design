'use client';

import React, { useEffect } from 'react';
import { Toaster, toast } from 'sonner';
import { toggleTheme, useTheme } from '@/app/lib/theme';

function isTyping(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return Boolean(t?.closest?.('input, textarea, select, [contenteditable="true"]'));
}

/** Shift+D switches light and dark on any page; also hosts the toaster so it matches. */
export default function ThemeController() {
  const theme = useTheme();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'D' || !e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      e.preventDefault();
      toast(toggleTheme() === 'dark' ? 'Dark mode' : 'Light mode');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return <Toaster theme={theme} position="bottom-center" />;
}
