'use client';

import { useSyncExternalStore } from 'react';
import type { CaptureCount } from '@/app/lib/capture-types';
import type { AccessCount } from '@/app/lib/share-types';

type State = { captures: CaptureCount; access: AccessCount };

/**
 * What's waiting in Review (things from the Chrome extension, and people asking to see
 * something shared), for the notice, the sidebar and the Library's bar.
 */
let state: State = { captures: { count: 0, latest: null }, access: { count: 0, latest: null } };
const listeners = new Set<() => void>();
const NONE = 0;
const same = (a: AccessCount, b: AccessCount) => a.count === b.count && a.latest === b.latest;

function set(next: State) {
  if (same(next.captures, state.captures) && same(next.access, state.access)) return;
  state = next;
  listeners.forEach((l) => l());
}
export const setReviewCount = (captures: CaptureCount) => set({ ...state, captures });
export const setAccessCount = (access: AccessCount) => set({ ...state, access });

/** Ask the server. Quiet on failure: the last count stands. */
export async function refreshReviewCount(): Promise<State> {
  const res = await fetch('/api/captures?count').catch(() => null);
  if (res?.ok) {
    const { access, ...captures } = (await res.json()) as CaptureCount & { access: AccessCount };
    set({ captures, access });
  }
  return state;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
/** Things from Chrome waiting. */
export const useReviewCount = () => useSyncExternalStore(subscribe, () => state.captures.count, () => NONE);
/** People asking for access. */
export const useAccessCount = () => useSyncExternalStore(subscribe, () => state.access.count, () => NONE);
