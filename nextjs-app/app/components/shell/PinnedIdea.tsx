'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import type { IdeaItem, IdeaKind, IdeaStatus } from '@/app/lib/ideas';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { DOCK_CARD, DOCK_MOTION } from './dock';
import { IDEA_CARD_CLOSED_EVENT, IDEA_SAVED_EVENT, openIdeaCapture } from './IdeaCapture';

/** An idea carried to the page it was left on. */
export type PinnedIdea = { id: string; text: string; kind: IdeaKind; status: IdeaStatus; page: string | null; item: IdeaItem | null };

const KEY = 'library:pinned-idea';
const KIND_LABEL: Record<IdeaKind, string> = { feature: 'Feature', fix: 'Fix', polish: 'Polish' };

/* A tiny store, kept in sessionStorage so it survives a reload of the page it was opened on. */
let pinned: PinnedIdea | null = null;
let folded = false;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) {
      const v = JSON.parse(raw) as { idea: PinnedIdea | null; folded: boolean };
      pinned = v.idea;
      folded = Boolean(v.folded);
    }
  } catch {}
}
function save() {
  try {
    if (pinned) sessionStorage.setItem(KEY, JSON.stringify({ idea: pinned, folded }));
    else sessionStorage.removeItem(KEY);
  } catch {}
  emit();
}
const subscribe = (l: () => void) => {
  load();
  listeners.add(l);
  return () => listeners.delete(l);
};
type Snap = { pinned: PinnedIdea | null; folded: boolean };
let snap: Snap = { pinned: null, folded: false };
const getSnap = () => {
  load();
  if (snap.pinned !== pinned || snap.folded !== folded) snap = { pinned, folded };
  return snap;
};
const SERVER: Snap = { pinned: null, folded: false };
/** The pinned idea right now (outside React's render). */
const current = (): PinnedIdea | null => pinned;

/** Carry an idea along to its page (from a link on Ideas). */
export function pinIdea(idea: PinnedIdea) {
  load();
  pinned = idea;
  folded = false;
  save();
}
export function unpinIdea() {
  pinned = null;
  save();
}
const setFolded = (v: boolean) => {
  folded = v;
  save();
};
const update = (change: Partial<PinnedIdea>) => {
  if (!pinned) return;
  pinned = { ...pinned, ...change };
  save();
};

const quiet = 'rounded-box px-1.5 py-0.5 text-muted transition-colors duration-150 ease-out hover:bg-off-white-dark hover:text-ink disabled:opacity-40';

/**
 * The idea you followed from Ideas, waiting in the bottom right of the page it was left
 * on (and any page after, until you close it): read it, edit it, or tick it off without
 * going back. Folds down to a pill. Leaves on its own when you go back to Ideas.
 */
export default function PinnedIdeaCard() {
  const pathname = usePathname();
  const { pinned: idea, folded: isFolded } = useSyncExternalStore(subscribe, getSnap, () => SERVER);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Back on Ideas, the list has it: let it go.
  const onIdeas = pathname.startsWith('/ideas');
  useEffect(() => {
    if (onIdeas && current()) unpinIdea();
  }, [onIdeas]);

  // Edits happen in the idea card; take the result back, and come back if it's cancelled.
  useEffect(() => {
    const onSaved = (e: Event) => {
      const d = (e as CustomEvent).detail as { id?: string; text?: string; kind?: IdeaKind } | null;
      const p = current();
      if (p && d?.id === p.id) update({ text: d.text ?? p.text, kind: d.kind ?? p.kind });
    };
    const onClosed = () => setEditing(false);
    window.addEventListener(IDEA_SAVED_EVENT, onSaved);
    window.addEventListener(IDEA_CARD_CLOSED_EVENT, onClosed);
    return () => {
      window.removeEventListener(IDEA_SAVED_EVENT, onSaved);
      window.removeEventListener(IDEA_CARD_CLOSED_EVENT, onClosed);
    };
  }, []);
  useEffect(() => {
    setMore(false);
    setError(null);
  }, [idea?.id]);

  async function setStatus(status: IdeaStatus) {
    if (!idea || busy) return;
    const before = idea.status;
    update({ status });
    setBusy(true);
    setError(null);
    const res = await fetch('/api/ideas', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: idea.id, status }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      update({ status: before });
      setError('Couldn’t update the idea');
    } else window.dispatchEvent(new Event(IDEA_SAVED_EVENT));
  }

  const show = Boolean(idea && !onIdeas && !editing);
  const long = (idea?.text.length ?? 0) > 220;
  const dot = idea?.status === 'done' ? 'bg-green-500' : idea?.status === 'doing' ? 'bg-yellow-400' : 'bg-muted';

  return (
    <AnimatePresence mode="popLayout">
      {show && idea && isFolded && (
        <motion.button
          key="pill"
          type="button"
          onClick={() => setFolded(false)}
          className={`pointer-events-auto flex h-8 max-w-[min(340px,calc(100vw-2rem))] items-center gap-2 rounded-full px-3 text-[13px] ${DOCK_CARD}`}
          {...DOCK_MOTION}
          transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          title="Show the idea"
        >
          <span aria-hidden className={`h-[7px] w-[7px] shrink-0 rounded-full ${dot}`} />
          <span className="shrink-0 font-content italic text-muted">Idea</span>
          <span className="truncate text-ink">{idea.text}</span>
        </motion.button>
      )}
      {show && idea && !isFolded && (
        <motion.section
          key="card"
          aria-label="Idea"
          className={`pointer-events-auto w-full p-3 text-[13px] leading-[1.45] sm:w-[380px] ${DOCK_CARD}`}
          {...DOCK_MOTION}
          transition={{ duration: DURATION.standard, ease: EASE_OUT }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setFolded(true);
            }
          }}
        >
          <div className="mb-1.5 flex items-center gap-2">
            <span aria-hidden className={`h-[7px] w-[7px] shrink-0 rounded-full ${dot}`} />
            <p className="flex-1 font-content italic text-muted">
              {KIND_LABEL[idea.kind]} idea{idea.status === 'doing' ? ', in progress' : idea.status === 'done' ? ', done' : ''}
            </p>
            <button
              type="button"
              onClick={() => setFolded(true)}
              aria-label="Fold into a pill"
              title="Fold  esc"
              className="px-1 text-[15px] leading-none text-muted transition-colors duration-150 ease-out hover:text-ink"
            >
              –
            </button>
            <button
              type="button"
              onClick={unpinIdea}
              aria-label="Close"
              title="Close"
              className="-mr-1 px-1 text-[15px] leading-none text-muted transition-colors duration-150 ease-out hover:text-ink"
            >
              ×
            </button>
          </div>
          <p className={`whitespace-pre-wrap text-[14px] text-ink ${long && !more ? 'line-clamp-5' : 'max-h-[40dvh] overflow-y-auto'}`}>{idea.text}</p>
          {long && (
            <button type="button" onClick={() => setMore((v) => !v)} className="mt-0.5 text-muted transition-colors duration-150 ease-out hover:text-ink">
              {more ? 'Less' : 'More'}
            </button>
          )}
          {error && <p className="mt-1 text-red-600">{error}</p>}
          <div className="-ml-1.5 mt-2 flex items-center gap-1">
            <button
              type="button"
              className={quiet}
              onClick={() => {
                setEditing(true);
                openIdeaCapture({ id: idea.id, text: idea.text, kind: idea.kind, page: idea.page, item: idea.item });
              }}
            >
              Edit
            </button>
            {idea.status !== 'done' && (
              <button type="button" disabled={busy} className={quiet} onClick={() => setStatus(idea.status === 'doing' ? 'open' : 'doing')}>
                {idea.status === 'doing' ? 'Back to Open' : 'In progress'}
              </button>
            )}
            <button type="button" disabled={busy} className={quiet} onClick={() => setStatus(idea.status === 'done' ? 'open' : 'done')}>
              {idea.status === 'done' ? 'Reopen' : 'Done'}
            </button>
            <span className="flex-1" />
            <Link href="/ideas" className={quiet}>
              Ideas
            </Link>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
