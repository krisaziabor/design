'use client';

/**
 * Research activity shared by every page: what the briefs are doing (from
 * /api/research/status, polled by the ResearchDock), briefs being planned right now, the
 * peek composer's draft, and when you last looked at each brief. The dock, the sidebar
 * dot and the notes panel all read and write it.
 */
import { useSyncExternalStore } from 'react';
import type { LibraryItem } from '@/app/lib/library-types';
import type { NoteRegion } from '@/app/lib/notes';
import type { BriefStatus, ResearchPhase } from '@/app/lib/research-status';

/** Something marked on an item but not saved as a note: sent along with the brief itself. */
export type Mark = {
  text: string;
  region: NoteRegion | null;
  time: number | null;
  end: number | null;
  colors: string[];
  /** The marked area, as a data URL. */
  snapshot: string | null;
};

/** What a brief will start from, waiting in the peek composer as a small card: a saved note, a mark, or a whole item. */
export type NoteChip = {
  kind: 'note' | 'mark' | 'item';
  itemId: string;
  /** The note's key; for a mark or an item, something that tells it from the others. */
  key: string;
  mark?: Mark;
  /** Called once it has gone into a brief, so the mark can be cleared where it was made. */
  onSent?: () => void;
  title: string;
  text: string;
  thumb: string | null;
  colors: string[];
  time: number | null;
  end?: number | null;
  region: boolean;
};

/** A brief whose plan is still being written (the POST hasn't returned), or failed to be. */
export type Planning = { tempId: string; title: string; chips: NoteChip[]; extra: string; further: boolean; error: string | null; at: string };

/** When you last looked at each brief; `hidden` is the phase you closed it from the pill at. */
type Seen = Record<string, { at: string; hidden?: ResearchPhase }>;

type State = {
  loaded: boolean;
  briefs: BriefStatus[];
  planning: Planning[];
  seen: Seen;
  draft: { chips: NoteChip[]; extra: string; further: boolean } | null;
};

const SEEN_KEY = 'library:research-seen';
export const MAX_DRAFT_NOTES = 5;
/** Fired after the site runs a brief's library, Are.na or museum searches, so an open Research page can refresh. */
export const RESEARCH_RAN_EVENT = 'library:research-ran';

let state: State = { loaded: false, briefs: [], planning: [], seen: {}, draft: null };
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const SERVER: State = state;

export function useResearch() {
  return useSyncExternalStore(subscribe, () => state, () => SERVER);
}

function readSeen(): Seen | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return raw ? (JSON.parse(raw) as Seen) : null;
  } catch {
    return null;
  }
}
function writeSeen(seen: Seen) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch {}
}

export function setBriefs(briefs: BriefStatus[]) {
  let seen = state.loaded ? state.seen : readSeen();
  if (!seen) {
    // First time on this browser: everything already finished counts as seen.
    seen = Object.fromEntries(briefs.filter((b) => b.phase === 'done' || b.phase === 'error').map((b) => [b.id, { at: b.activityAt }]));
    writeSeen(seen);
  }
  set({ loaded: true, briefs, seen });
}

/**
 * You've looked at this brief as it stands. With `close`, it also leaves the pill until its
 * phase changes (a brief still searching otherwise stays there while you're elsewhere).
 */
export function markSeen(id: string, close = false) {
  const b = state.briefs.find((x) => x.id === id);
  if (!b) return;
  const cur = state.seen[id];
  const hidden = close ? b.phase : cur?.hidden;
  if (cur && cur.at >= b.activityAt && cur.hidden === hidden) return;
  const seen = { ...state.seen, [id]: { at: b.activityAt, ...(hidden ? { hidden } : {}) } };
  writeSeen(seen);
  set({ seen });
}

/** Has something happened since you last looked? */
export const isUnseen = (b: BriefStatus, seen: Seen) => !seen[b.id] || seen[b.id].at < b.activityAt;

/**
 * What the pill lists: briefs still searching (unless closed at this phase) and finished
 * ones you haven't looked at yet.
 */
export function visibleBriefs(s: State) {
  return s.briefs.filter((b) => {
    if (b.phase === 'working' || b.phase === 'partial') return s.seen[b.id]?.hidden !== b.phase;
    return isUnseen(b, s.seen);
  });
}

/** The phase the dot shows: the one most worth your attention. */
export function topPhase(s: State): ResearchPhase | 'planning' | null {
  const list = visibleBriefs(s);
  if (s.planning.some((p) => p.error) || list.some((b) => b.phase === 'error')) return 'error';
  if (list.some((b) => b.phase === 'done')) return 'done';
  if (list.some((b) => b.phase === 'partial' && isUnseen(b, s.seen))) return 'partial';
  if (list.length) return 'working';
  if (s.planning.length) return 'planning';
  return null;
}

/* ---- the peek composer ---- */

/** A whole item as a starting point. */
export const itemChip = (item: Pick<LibraryItem, 'id' | 'title' | 'thumb'>): NoteChip => ({
  kind: 'item',
  itemId: item.id,
  key: 'item',
  title: item.title,
  text: '',
  thumb: item.thumb,
  colors: [],
  time: null,
  region: false,
});

/**
 * Add a starting point to the peek composer (opening it). The same one twice just refreshes
 * its card, and marking an area of an item already there narrows it to the area. `further`
 * switches Go further on; left out, the switch stays as it is.
 */
export function addToResearch(chip: NoteChip, further?: boolean) {
  const d = state.draft ?? { chips: [], extra: '', further: false };
  const others = d.chips.filter((c) => c.itemId !== chip.itemId || (c.key !== chip.key && !(chip.kind === 'mark' && c.kind === 'item')));
  set({ draft: { ...d, further: further ?? d.further, chips: [...others, chip].slice(-MAX_DRAFT_NOTES) } });
}
export function removeChip(itemId: string, key: string) {
  if (!state.draft) return;
  const chips = state.draft.chips.filter((c) => !(c.itemId === itemId && c.key === key));
  set({ draft: chips.length ? { ...state.draft, chips } : null });
}
export const setExtra = (extra: string) => state.draft && set({ draft: { ...state.draft, extra } });
export const setFurther = (further: boolean) => state.draft && set({ draft: { ...state.draft, further } });
export const closeDraft = () => set({ draft: null });

let refreshNow: () => void = () => {};
/** Registered by the dock: fetch the status now instead of at the next tick. */
export const onRefresh = (fn: () => void) => {
  refreshNow = fn;
};
/** Returns nothing on purpose: it's called from effects, where a return value is taken as cleanup. */
export const refreshResearch = (): void => {
  refreshNow();
};

/** Send the draft: plan the brief in the background and show it in the pill meanwhile. */
export async function sendDraft(): Promise<string | null> {
  const d = state.draft;
  if (!d?.chips.length) return null;
  const tempId = `planning-${Date.now()}`;
  const [first] = d.chips;
  const title =
    d.chips.length > 1
      ? `From ${d.chips.length} references`
      : `From ${first.kind === 'note' ? 'a note on ' : first.region ? 'an area of ' : ''}“${first.title}”`;
  set({ draft: null, planning: [...state.planning, { tempId, title, chips: d.chips, extra: d.extra, further: d.further, error: null, at: new Date().toISOString() }] });
  d.chips.forEach((c) => c.onSent?.());
  try {
    const res = await fetch('/api/mobbin/briefs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brief: d.extra.trim() || undefined, fromNotes: d.chips.map((c) => (c.kind === 'note' ? { itemId: c.itemId, key: c.key } : { itemId: c.itemId, mark: c.mark })), further: d.further }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || 'Couldn’t start the brief');
    // Keep the planning row until the brief itself shows up in the status.
    await new Promise<void>((resolve) => {
      refreshResearch();
      const started = Date.now();
      const check = () => {
        if (state.briefs.some((b) => b.id === j.id) || Date.now() - started > 8000) {
          unsub();
          resolve();
        }
      };
      const unsub = subscribe(check);
      check();
    });
    set({ planning: state.planning.filter((p) => p.tempId !== tempId) });
    return j.id as string;
  } catch (e) {
    const error = e instanceof Error ? e.message : 'Couldn’t start the brief';
    set({ planning: state.planning.map((p) => (p.tempId === tempId ? { ...p, error } : p)) });
    return null;
  }
}

/** Put a failed brief back in the composer to try again. */
export function retryPlanning(tempId: string) {
  const p = state.planning.find((x) => x.tempId === tempId);
  if (!p) return;
  set({ planning: state.planning.filter((x) => x !== p), draft: { chips: p.chips, extra: p.extra, further: p.further } });
}
export const dropPlanning = (tempId: string) => set({ planning: state.planning.filter((x) => x.tempId !== tempId) });
