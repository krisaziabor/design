'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '@/app/components/shell/toast';

const PAUSE_MS = 700;

export type SaveState = 'idle' | 'saving' | 'saved';

/** Sends a change, and says so when it can't. `leaving` lets it finish after the page has gone. */
export async function patchJson(url: string, body: unknown, leaving = false) {
  const res = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: leaving }).catch(() => null);
  if (res?.ok) return true;
  const j = await res?.json().catch(() => ({}));
  toast.error(j?.error ?? 'Couldn’t save. The words are still here; change one to try again.');
  return false;
}

/** Saves what's being written a moment after the writing stops, one save at a time, and on the way out. */
export function useAutosave<T>(save: (value: T, leaving: boolean) => Promise<boolean>) {
  const [state, setState] = useState<SaveState>('idle');
  const waiting = useRef<{ value: T } | null>(null);
  const busy = useRef(false);
  const timer = useRef<number>(undefined);
  const saver = useRef(save);
  saver.current = save;

  const flush = useCallback(async (leaving = false) => {
    window.clearTimeout(timer.current);
    if (busy.current && !leaving) return;
    const next = waiting.current;
    if (!next) return;
    waiting.current = null;
    busy.current = true;
    if (!leaving) setState('saving');
    const ok = await saver.current(next.value, leaving);
    busy.current = false;
    if (leaving) return;
    // More was written while that was on its way.
    if (waiting.current) void flush();
    else setState(ok ? 'saved' : 'idle');
  }, []);

  const push = useCallback(
    (value: T) => {
      waiting.current = { value };
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), PAUSE_MS);
    },
    [flush],
  );

  useEffect(() => {
    const leave = () => void flush(true);
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, [flush]);

  return { push, flush, state };
}
