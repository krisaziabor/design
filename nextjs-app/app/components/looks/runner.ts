'use client';

import { useSyncExternalStore } from 'react';
import { LOOKS_AT_ONCE, MAX_FRAMES, type LookAsk, type PendingLook } from '@/app/lib/look-types';
import { stillFrom, videoFrames } from '@/app/lib/ingest/client-media';

/**
 * Has Claude put pictures into words, a few at a time, from whichever page is open. New
 * items are described on their own; the rest of the library only when asked, since it
 * costs money. Leaving the site stops it, and what was described stays described.
 */

const NEW_PER_VISIT = 12;
const SIDE_BY_SIDE = 3;
const GIVE_UP_AFTER = 3;

type State = {
  /** Null until it's known. */
  left: number | null;
  running: boolean;
  done: number;
  total: number;
  /** Couldn't be read this time. */
  missed: number;
  error: string | null;
};
let state: State = { left: null, running: false, done: 0, total: 0, missed: 0, error: null };
const START = state;
const listeners = new Set<() => void>();
const set = (p: Partial<State>) => {
  state = { ...state, ...p };
  listeners.forEach((l) => l());
};
export const useLooks = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => START,
  );

let stopping = false;
export const stopLooks = () => {
  stopping = true;
};

async function pendingLooks(): Promise<PendingLook[] | null> {
  const res = await fetch('/api/looks').catch(() => null);
  if (!res?.ok) return null;
  return ((await res.json()) as { pending: PendingLook[] }).pending;
}

export async function countLooks() {
  if (state.running) return;
  const pending = await pendingLooks();
  if (pending && !state.running) set({ left: pending.length });
}

/** A hidden tab doesn't load video, so frames wait until this one is looked at again. */
const seen = () =>
  document.visibilityState === 'visible'
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
        const on = () => {
          if (document.visibilityState !== 'visible') return;
          document.removeEventListener('visibilitychange', on);
          resolve();
        };
        document.addEventListener('visibilitychange', on);
      });

async function prepare(p: PendingLook): Promise<LookAsk> {
  if (!p.file) return { id: p.id };
  if (!p.isVideo) {
    const frame = await stillFrom(p.file);
    return { id: p.id, frames: frame ? [frame] : [] };
  }
  await seen();
  return { id: p.id, ...(await videoFrames(p.file, MAX_FRAMES, !p.hasPicture)) };
}

async function run(list: PendingLook[]) {
  stopping = false;
  set({ running: true, done: 0, missed: 0, total: list.length, error: null });
  const batches: PendingLook[][] = [];
  // Pictures first: they're quick, and don't need the tab in view.
  const ordered = [...list.filter((p) => !p.file), ...list.filter((p) => p.file)];
  for (let i = 0; i < ordered.length; i += LOOKS_AT_ONCE) batches.push(ordered.slice(i, i + LOOKS_AT_ONCE));
  let failures = 0;

  const work = async () => {
    for (let batch = batches.shift(); batch && !stopping; batch = batches.shift()) {
      const items: LookAsk[] = [];
      for (const p of batch) if (!stopping) items.push(await prepare(p));
      if (stopping) return;
      const res = await fetch('/api/looks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items }) }).catch(() => null);
      const json = await res?.json().catch(() => null);
      if (res?.ok) {
        failures = 0;
        const n = (json.done as string[]).length;
        set({ done: state.done + n, missed: state.missed + batch.length - n, left: Math.max(0, (state.left ?? 0) - n) });
        continue;
      }
      set({ missed: state.missed + batch.length });
      if (json?.stop || ++failures >= GIVE_UP_AFTER) {
        stopping = true;
        set({ error: json?.error ?? 'Couldn’t reach the server' });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(SIDE_BY_SIDE, batches.length) }, work));
  set({ running: false });
}

/** One tab at a time, so nothing is described (and paid for) twice. */
async function alone(fn: () => Promise<void>) {
  if (state.running) return;
  if (!navigator.locks) return fn();
  await navigator.locks.request('library-looks', { ifAvailable: true }, async (lock) => {
    if (lock) await fn();
  });
}

/** Describe everything that hasn't been. */
export const describeAll = () =>
  alone(async () => {
    const pending = await pendingLooks();
    if (!pending) return set({ error: 'Couldn’t reach the server' });
    set({ left: pending.length });
    if (pending.length) await run(pending);
  });

let tried = new Set<string>();
/** Describe what was added lately, quietly. */
export const describeNew = () =>
  alone(async () => {
    const pending = await pendingLooks();
    if (!pending) return;
    set({ left: pending.length });
    const fresh = pending.filter((p) => p.recent && !tried.has(p.id)).slice(0, NEW_PER_VISIT);
    tried = new Set([...tried, ...fresh.map((p) => p.id)]);
    if (fresh.length) await run(fresh);
  });
