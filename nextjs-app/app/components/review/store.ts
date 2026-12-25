'use client';

import { useSyncExternalStore } from 'react';
import type { CaptureCount } from '@/app/lib/capture-types';

/** How many things from the Chrome extension are waiting, shared by the notice, the sidebar and the Library's bar. */
let state: CaptureCount = { count: 0, latest: null };
const listeners = new Set<() => void>();
const NONE = 0;

export function setReviewCount(next: CaptureCount) {
  if (next.count === state.count && next.latest === state.latest) return;
  state = next;
  listeners.forEach((l) => l());
}

/** Ask the server. Quiet on failure: the last count stands. */
export async function refreshReviewCount(): Promise<CaptureCount> {
  const res = await fetch('/api/captures?count').catch(() => null);
  if (res?.ok) setReviewCount((await res.json()) as CaptureCount);
  return state;
}

export function useReviewCount() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state.count,
    () => NONE,
  );
}
