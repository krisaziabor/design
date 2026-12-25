'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import AppShell from '@/app/components/shell/AppShell';
import { toast } from '@/app/components/shell/toast';
import { isFiled, type Capture, type CaptureEdit } from '@/app/lib/capture-types';
import type { LibraryCollection, LibraryTypeDef } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import CaptureCard from './CaptureCard';
import GetExtension from './GetExtension';
import { setReviewCount } from './store';

const SAVE_AFTER_MS = 500;
/** While something is still being copied or filed, look again this often. */
const LOOK_AGAIN_MS = 2500;
/** Filing that has taken this long was cut off; ask for it again (the server checks too). */
const STALLED_MS = 155_000;

function isTyping(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return Boolean(t?.closest?.('input, textarea, select, [contenteditable="true"]'));
}

const isReady = (c: Capture) => !c.working && isFiled(c);

const send = (id: string, body: unknown, keepalive = false) =>
  fetch(`/api/captures/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive });

/**
 * /review: what the Chrome extension saved, before any of it is in the library. Each one
 * can be renamed, refiled, given a note, added or removed; Add all takes everything ready.
 */
export default function ReviewView({ captures, types, collections }: { captures: Capture[]; types: LibraryTypeDef[]; collections: LibraryCollection[] }) {
  const router = useRouter();
  const [items, setItems] = useState(captures);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const [adding, setAdding] = useState<Set<string>>(new Set());
  const [cursor, setCursor] = useState<string | null>(null);
  const [extra, setExtra] = useState<LibraryCollection[]>([]);
  const allCollections = useMemo(() => [...collections, ...extra.filter((e) => !collections.some((c) => c.id === e.id))], [collections, extra]);

  useEffect(() => setReviewCount({ count: items.length, latest: items[0]?.capturedAt ?? null }), [items]);

  // ── Edits: shown at once, saved a moment after you stop ──
  const pending = useRef(new Map<string, { edit: CaptureEdit; timer: number }>());
  /** Edits on their way, so adding waits for them. */
  const inFlight = useRef(new Map<string, Promise<unknown>>());
  /** How many times each was edited here, so a list fetched before an edit landed doesn't undo it on screen. */
  const edits = useRef(new Map<string, number>());
  /** Things removed or added here, so a list fetched just before doesn't bring them back. */
  const gone = useRef(new Set<string>());

  const flush = useCallback((id: string, keepalive = false) => {
    const p = pending.current.get(id);
    if (p) {
      window.clearTimeout(p.timer);
      pending.current.delete(id);
      const job = (inFlight.current.get(id) ?? Promise.resolve())
        .then(() => send(id, p.edit, keepalive))
        .then((res) => {
          if (!res.ok) throw new Error();
        })
        .catch(() => {
          toast.error('Couldn’t save that change');
          // Keep it, so the next edit (or adding) tries again.
          const newer = pending.current.get(id);
          pending.current.set(id, { edit: { ...p.edit, ...newer?.edit }, timer: newer?.timer ?? 0 });
        });
      inFlight.current.set(id, job);
      job.finally(() => inFlight.current.get(id) === job && inFlight.current.delete(id));
    }
    return inFlight.current.get(id) ?? Promise.resolve();
  }, []);

  const edit = useCallback(
    (id: string, change: CaptureEdit) => {
      edits.current.set(id, (edits.current.get(id) ?? 0) + 1);
      setItems((list) => list.map((c) => (c.id === id ? { ...c, ...change } : c)));
      const p = pending.current.get(id);
      if (p) window.clearTimeout(p.timer);
      pending.current.set(id, { edit: { ...p?.edit, ...change }, timer: window.setTimeout(() => flush(id), SAVE_AFTER_MS) });
    },
    [flush],
  );

  useEffect(() => {
    const waiting = pending.current;
    const leave = () => [...waiting.keys()].forEach((id) => flush(id, true));
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, [flush]);

  // ── Keeping up: more can arrive, and Claude files what's here ──
  const refresh = useCallback(async () => {
    const before = new Map(edits.current);
    const saving = new Set([...pending.current.keys(), ...inFlight.current.keys()]);
    const res = await fetch('/api/captures').catch(() => null);
    if (!res?.ok) return;
    const { captures: fresh } = (await res.json()) as { captures: Capture[] };
    setItems((list) =>
      fresh
        .filter((c) => !gone.current.has(c.id))
        .map((c) => {
          const mine = list.find((x) => x.id === c.id);
          const unsaved = saving.has(c.id) || pending.current.has(c.id) || before.get(c.id) !== edits.current.get(c.id);
          return mine && unsaved ? { ...c, title: mine.title, filing: mine.filing, note: mine.note } : c;
        }),
    );
  }, []);

  useEffect(() => {
    const onFocus = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('library:captured', refresh);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      document.removeEventListener('library:captured', refresh);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [refresh]);

  const working = items.filter((c) => c.working).length;
  const nudged = useRef(new Set<string>());
  useEffect(() => {
    if (!working) return;
    const t = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      for (const c of itemsRef.current) {
        if (!c.working || nudged.current.has(c.id) || Date.now() - Date.parse(c.capturedAt) < STALLED_MS) continue;
        nudged.current.add(c.id);
        fetch(`/api/captures/${c.id}`, { method: 'POST' }).catch(() => {});
      }
      refresh();
    }, LOOK_AGAIN_MS);
    return () => window.clearInterval(t);
  }, [working, refresh]);

  // ── Adding and removing ──
  const add = useCallback(
    async (ids: string[]) => {
      const go = ids.filter((id) => itemsRef.current.some((c) => c.id === id && isReady(c)));
      if (!go.length) return;
      setAdding((s) => new Set([...s, ...go]));
      const titles = new Map(itemsRef.current.map((c) => [c.id, c.title]));
      if (go.length > 1) toast.loading(`Adding ${go.length} items…`, { id: 'review-add' });
      try {
        await Promise.all(go.map((id) => flush(id)));
        if (go.some((id) => pending.current.has(id))) throw new Error('Couldn’t save your changes, so nothing was added');
        const res = await fetch('/api/captures/add', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: go }) });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || 'Couldn’t add that');
        const added = json.added as { from: string; id: string }[];
        added.forEach((a) => gone.current.add(a.from));
        setItems((list) => list.filter((c) => !gone.current.has(c.id)));
        const left = go.length - added.length;
        if (!added.length) toast.error('Couldn’t add that', { id: 'review-add' });
        else if (added.length === 1 && !left)
          toast.success(`Added “${titles.get(added[0].from)}”`, {
            id: 'review-add',
            duration: 5000,
            action: { label: 'Open', onClick: () => router.push(`/elements/${added[0].id}`) },
          });
        else
          toast.success(`Added ${added.length} items${left ? `, ${left} left here` : ''}`, {
            id: 'review-add',
            duration: 5000,
            action: { label: 'Open Library', onClick: () => router.push('/') },
          });
      } catch (e) {
        toast.error(e instanceof Error && e.message ? e.message : 'Couldn’t add that', { id: 'review-add' });
        refresh();
      } finally {
        setAdding((s) => new Set([...s].filter((id) => !go.includes(id))));
      }
    },
    [flush, refresh, router],
  );

  const remove = useCallback(
    async (id: string) => {
      const c = itemsRef.current.find((x) => x.id === id);
      if (!c) return;
      gone.current.add(id);
      setItems((list) => list.filter((x) => x.id !== id));
      const back = () => {
        gone.current.delete(id);
        return refresh();
      };
      // The card goes at once, so its Undo comes at once too, and waits for the removal it undoes.
      const removing = flush(id)
        .then(() => send(id, { removed: true }))
        .then((res) => res.ok)
        .catch(() => false);
      toast(`Removed “${c.title}”`, {
        duration: 8000,
        action: {
          label: 'Undo',
          onClick: async () => {
            if (!(await removing)) return;
            const undone = await send(id, { removed: false }).catch(() => null);
            if (!undone?.ok) toast.error('Couldn’t bring it back');
            back();
          },
        },
      });
      if (!(await removing)) {
        toast.error('Couldn’t remove that');
        back();
      }
    },
    [flush, refresh],
  );

  // ── Keys ──
  const ready = items.filter(isReady);
  const addAll = useCallback(() => add(itemsRef.current.filter(isReady).map((c) => c.id)), [add]);
  const cursorRef = useRef(cursor);
  cursorRef.current = cursor;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      const list = itemsRef.current;
      const at = list.findIndex((c) => c.id === cursorRef.current);
      const card = (id: string) => document.getElementById(`review-${id}`);
      if (e.key === 'j' || e.key === 'k') {
        if (!list.length) return;
        e.preventDefault();
        const next = at < 0 ? 0 : Math.max(0, Math.min(list.length - 1, at + (e.key === 'j' ? 1 : -1)));
        setCursor(list[next].id);
        card(list[next].id)?.scrollIntoView({ block: 'nearest' });
        return;
      }
      // A focused button keeps its own Enter.
      if (e.key === 'Enter' && (e.target as HTMLElement | null)?.closest?.('button, a, video')) return;
      if (e.key === 'Enter' && e.shiftKey) {
        e.preventDefault();
        addAll();
        return;
      }
      if (at < 0) return;
      const id = list[at].id;
      const field = (name: string) => card(id)?.querySelector<HTMLElement>(`[aria-label="${name}"]`)?.focus();
      const moveOn = () => setCursor(list[at + 1]?.id ?? list[at - 1]?.id ?? null);
      if (e.key === 'Enter') {
        if (!isReady(list[at])) return;
        moveOn();
        add([id]);
      } else if (e.key === 'x') {
        moveOn();
        remove(id);
      } else if (e.key === 'e') field('Title');
      else if (e.key === 'n') field('Note');
      else if (e.key === 'Escape') return setCursor(null);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [add, addAll, remove]);

  const unfiled = items.filter((c) => !c.working && !isFiled(c)).length;
  const status = [working && `${working} still filing`, unfiled && `${unfiled} ${unfiled === 1 ? 'needs' : 'need'} a Type`].filter(Boolean).join(' · ');

  return (
    <AppShell
      title={
        <>
          Review {items.length > 0 && <span className="tabular-nums text-black/30">{items.length}</span>}
        </>
      }
      actions={
        items.length > 0 && (
          <div className="flex items-center gap-3">
            {status && <span className="hidden tabular-nums text-muted sm:inline">{status}</span>}
            <button
              type="button"
              onClick={addAll}
              disabled={!ready.length || adding.size > 0}
              title={ready.length ? 'Add everything that’s ready  ⇧↵' : 'Nothing is ready yet'}
              className="h-7 whitespace-nowrap rounded-box bg-ink px-2.5 text-off-white transition-opacity duration-150 ease-out disabled:opacity-40"
            >
              {ready.length && ready.length < items.length ? `Add ${ready.length} ready` : 'Add all'}
            </button>
          </div>
        )
      }
    >
      <div className="mx-auto max-w-[880px] px-4 pb-24 pt-4 md:px-6">
        <p className="max-w-[60ch] text-muted">
          {items.length
            ? 'Saved with the Chrome extension, and not in your library yet. Change anything that’s off, then add them. Edits save as you go.'
            : 'Nothing to review. What you save with the Chrome extension waits here until you add it.'}
        </p>
        <ul className="mt-6 flex flex-col">
          <AnimatePresence initial={false} mode="popLayout">
            {items.map((c) => (
              <motion.li
                key={c.id}
                id={`review-${c.id}`}
                layout="position"
                initial={{ opacity: 0, y: 6, filter: 'blur(2px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -4, filter: 'blur(2px)' }}
                transition={{ duration: DURATION.standard, ease: EASE_OUT }}
                className="scroll-mt-20 border-t border-hairline py-6"
                onPointerDown={() => setCursor(c.id)}
              >
                <CaptureCard
                  capture={c}
                  types={types}
                  collections={allCollections}
                  selected={cursor === c.id}
                  adding={adding.has(c.id)}
                  onEdit={(change) => edit(c.id, change)}
                  onCollectionCreated={(n) => setExtra((l) => [...l, n])}
                  onAdd={() => add([c.id])}
                  onRemove={() => remove(c.id)}
                />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <GetExtension empty={items.length === 0} />
      </div>
    </AppShell>
  );
}
