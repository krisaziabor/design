'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import AppShell from '@/app/components/shell/AppShell';
import { toast } from '@/app/components/shell/toast';
import { FILING_FAILURES, isFailed, isFiled, whyFailed, type Capture, type CaptureEdit } from '@/app/lib/capture-types';
import type { LibraryCollection, LibraryTypeDef } from '@/app/lib/library-types';
import { EASE_OUT } from '@/app/lib/motion';
import type { PendingAccess } from '@/app/lib/share-types';
import AccessRequests from './AccessRequests';
import LooksCard from '@/app/components/looks/LooksCard';
import { describeNew } from '@/app/components/looks/runner';
import { addOnCommandEnter, CaptureActions, CaptureFields } from './CaptureEditor';
import GetExtension from './GetExtension';
import ReviewWall, { type Pick } from './ReviewWall';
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

/** The one reason they all failed, or null when there were several. */
const sharedReason = (list: Capture[]) => (list.length && list.every((c) => c.failed === list[0].failed) ? list[0].failed : null);

const isReady = (c: Capture) => !c.working && isFiled(c);

const send = (id: string, body: unknown, keepalive = false) =>
  fetch(`/api/captures/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive });

/**
 * /review: what the Chrome extension saved, before any of it is in the library. Everything
 * waiting fills the page as a wall of pictures; pressing one opens its details in a card that
 * floats beside it. Add all takes everything ready. Anyone asking to see something shared comes
 * first, above the wall.
 */
export default function ReviewView({ captures, requests, types, collections }: { captures: Capture[]; requests: PendingAccess[]; types: LibraryTypeDef[]; collections: LibraryCollection[] }) {
  const router = useRouter();
  const [items, setItems] = useState(captures);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const [adding, setAdding] = useState<Set<string>>(new Set());
  const [pick, setPick] = useState<Pick | null>(null);
  const pickRef = useRef(pick);
  pickRef.current = pick;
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
  /** Retries being asked for, and how many times that began or ended: a list fetched meanwhile still says they failed. */
  const asking = useRef(0);
  const asked = useRef(0);
  const refresh = useCallback(async () => {
    const round = asked.current;
    const before = new Map(edits.current);
    const saving = new Set([...pending.current.keys(), ...inFlight.current.keys()]);
    const res = await fetch('/api/captures').catch(() => null);
    if (!res?.ok) return;
    const { captures: fresh } = (await res.json()) as { captures: Capture[] };
    if (asking.current || round !== asked.current) return;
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
        const since = c.workingSince ?? c.capturedAt;
        if (!c.working || nudged.current.has(c.id + since) || Date.now() - Date.parse(since) < STALLED_MS) continue;
        nudged.current.add(c.id + since);
        fetch(`/api/captures/${c.id}`, { method: 'POST' }).catch(() => {});
      }
      refresh();
    }, LOOK_AGAIN_MS);
    return () => window.clearInterval(t);
  }, [working, refresh]);

  // ── Trying again ──
  /** Being filed again; once they're all done, a toast says how it went. */
  const retrying = useRef(new Set<string>());
  const retry = useCallback(
    async (ids: string[]) => {
      const go = ids.filter((id) => itemsRef.current.some((c) => c.id === id && isFailed(c)));
      if (!go.length) return;
      const mark = (working: boolean) =>
        setItems((list) => list.map((c) => (go.includes(c.id) ? { ...c, working, workingSince: working ? new Date().toISOString() : null } : c)));
      asking.current++;
      asked.current++;
      mark(true);
      let started = false;
      try {
        // What was edited goes first, so filing knows to leave it alone.
        await Promise.all(go.map((id) => flush(id)));
        if (go.some((id) => pending.current.has(id))) return;
        const res = await fetch('/api/captures/retry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: go }) });
        if (!res.ok) throw new Error();
        started = true;
        ((await res.json()).started as string[]).forEach((id) => retrying.current.add(id));
      } catch {
        toast.error('Couldn’t try again');
      } finally {
        asking.current--;
        asked.current++;
        if (!started) mark(false);
        refresh();
      }
    },
    [flush, refresh],
  );

  useEffect(() => {
    if (!retrying.current.size || asking.current) return;
    const mine = items.filter((c) => retrying.current.has(c.id));
    if (mine.some((c) => c.working)) return;
    retrying.current.clear();
    const failed = mine.filter(isFailed);
    const filed = mine.filter(isFiled);
    const why = sharedReason(failed);
    if (failed.length) toast.error(failed.length === 1 ? whyFailed(why!) : `Claude couldn’t file ${failed.length} items${why ? `: ${FILING_FAILURES[why]}` : ''}`);
    else if (filed.length) toast.success(filed.length === 1 ? `Filed “${filed[0].title}”` : `Filed ${filed.length} items`);
  }, [items]);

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
        if (go.some((id) => pending.current.has(id))) throw new Error('Couldn’t save the changes, so nothing was added');
        const res = await fetch('/api/captures/add', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: go }) });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || 'Couldn’t add that');
        const added = json.added as { from: string; id: string }[];
        added.forEach((a) => gone.current.add(a.from));
        setItems((list) => list.filter((c) => !gone.current.has(c.id)));
        const left = go.length - added.length;
        if (added.length) void describeNew();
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
  /** On to the next one, before this one leaves. An open card stays open, and goes along. */
  const moveOn = useCallback((id: string) => {
    const list = itemsRef.current;
    const i = list.findIndex((c) => c.id === id);
    const next = list[i + 1] ?? list[i - 1];
    setPick((p) => (next ? { id: next.id, open: Boolean(p?.open), reveal: true } : null));
  }, []);
  const addOne = useCallback(
    (id: string) => {
      const c = itemsRef.current.find((x) => x.id === id);
      if (!c || !isReady(c)) return;
      moveOn(id);
      add([id]);
    },
    [add, moveOn],
  );
  const removeOne = useCallback(
    (id: string) => {
      moveOn(id);
      remove(id);
    },
    [moveOn, remove],
  );
  const isUnfiled = (c: Capture) => !c.working && !isFiled(c);
  /** Opens the next one without a Type, going round to the start. */
  const nextUnfiled = () => {
    const i = items.findIndex((c) => c.id === pick?.id);
    const next = items.slice(i + 1).find(isUnfiled) ?? items.find(isUnfiled);
    if (next) setPick({ id: next.id, open: true, reveal: true });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      const list = itemsRef.current;
      const open = Boolean(pickRef.current?.open);
      const at = list.findIndex((c) => c.id === pickRef.current?.id);
      const step = { j: 1, ArrowDown: 1, ArrowRight: 1, k: -1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (step) {
        if (!list.length || (e.target as HTMLElement | null)?.closest?.('[role="radiogroup"]')) return;
        e.preventDefault();
        const id = list[at < 0 ? 0 : Math.max(0, Math.min(list.length - 1, at + step))].id;
        setPick({ id, open, reveal: true });
        document.getElementById(`review-${id}`)?.querySelector<HTMLElement>('[data-review-tile]')?.focus({ preventScroll: true });
        return;
      }
      // A focused button keeps its own Enter, except a tile: ↵ opens its card, then adds it.
      if (e.key === 'Enter' && (e.target as HTMLElement | null)?.closest?.('button:not([data-review-tile]), a')) return;
      if (e.key === 'Enter' && e.shiftKey) {
        e.preventDefault();
        addAll();
        return;
      }
      if (at < 0) return;
      const id = list[at].id;
      const inCard = (selector: string) => document.querySelector<HTMLElement>(`[data-review-card] ${selector}`);
      const field = (name: string) => {
        setPick({ id, open: true, reveal: true });
        requestAnimationFrame(() => {
          const el = inCard(`[aria-label="${name}"]`) as HTMLTextAreaElement | null;
          el?.focus({ preventScroll: true });
          el?.setSelectionRange(el.value.length, el.value.length);
        });
      };
      if (e.key === 'Enter') {
        if (open) addOne(id);
        else setPick({ id, open: true, reveal: true });
      } else if (e.key === 'x') removeOne(id);
      else if (e.key === 'e') field('Title');
      else if (e.key === 'n') field('Note');
      else if (e.key === 'Escape') return setPick(open ? { id, open: false, reveal: false } : null);
      // The card comes after the whole wall in the page, so Tab steps into it from its picture.
      else if (e.key === 'Tab' && !e.shiftKey && open && (e.target as HTMLElement | null)?.closest?.('[data-review-tile]')) inCard('textarea')?.focus({ preventScroll: true });
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [addAll, addOne, removeOne]);

  const unfiled = items.filter(isUnfiled).length;
  const failed = items.filter(isFailed);
  const failedWhy = sharedReason(failed);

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
            {working > 0 && <span className="hidden tabular-nums text-muted sm:inline">{working} still filing</span>}
            {unfiled > 0 && (
              <button
                type="button"
                onClick={nextUnfiled}
                title="Open the next one without a Type"
                // A phone has room for one of the two, and trying again is the one that may settle them all.
                className={`${failed.length ? 'hidden sm:block' : ''} whitespace-nowrap tabular-nums text-muted transition-colors duration-150 ease-out hover:text-ink`}
              >
                {unfiled} {unfiled === 1 ? 'needs' : 'need'} a Type
              </button>
            )}
            {failed.length > 0 && (
              <button
                type="button"
                onClick={() => retry(failed.map((c) => c.id))}
                title={`Claude couldn’t file ${failed.length}${failedWhy ? `: ${FILING_FAILURES[failedWhy]}` : ''}`}
                className="flex items-center gap-1.5 whitespace-nowrap tabular-nums text-muted transition-colors duration-150 ease-out hover:text-ink"
              >
                <span aria-hidden className="h-[7px] w-[7px] shrink-0 rounded-full bg-red-500" />
                {failed.length === 1 ? 'Try again' : `Try ${failed.length} again`}
              </button>
            )}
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
      <div
        className="min-h-[calc(100dvh-56px)] px-4 pb-24 pt-1 md:px-6"
        // Pressing anywhere off the card closes it; pressing another picture moves it there.
        onPointerDown={(e) => {
          if (pick?.open && !(e.target as HTMLElement).closest('[data-review-card], [data-review-tile]')) setPick({ ...pick, open: false, reveal: false });
        }}
      >
        <AccessRequests initial={requests} />
        <LooksCard />
        {items.length ? (
          <>
            <p className="mb-5 text-muted">Saved with the Chrome extension, and not in the library yet.</p>
            <ReviewWall
              items={items}
              pick={pick}
              adding={adding}
              types={types}
              collections={allCollections}
              onPick={setPick}
              onReach={(id) => setPick((p) => (p?.id === id ? p : { id, open: Boolean(p?.open), reveal: true }))}
              card={(c) => (
                <div className="flex min-h-0 flex-col" onKeyDown={addOnCommandEnter(() => addOne(c.id))}>
                  <motion.div
                    key={c.id}
                    className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-4 pt-3"
                    initial={{ opacity: 0.4 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.12, ease: EASE_OUT }}
                  >
                    <CaptureFields
                      capture={c}
                      types={types}
                      collections={allCollections}
                      adding={adding.has(c.id)}
                      onEdit={(change) => edit(c.id, change)}
                      onCollectionCreated={(n) => setExtra((l) => [...l, n])}
                      onRetry={() => retry([c.id])}
                      onClose={() => setPick({ id: c.id, open: false, reveal: false })}
                    />
                  </motion.div>
                  <div className="shrink-0 border-t border-hairline py-2.5 pl-4 pr-2.5">
                    <CaptureActions
                      capture={c}
                      adding={adding.has(c.id)}
                      idle={`${items.indexOf(c) + 1} of ${items.length}`}
                      onAdd={() => addOne(c.id)}
                      onRemove={() => removeOne(c.id)}
                    />
                  </div>
                </div>
              )}
            />
            <div className="mt-12">
              <GetExtension empty={false} />
            </div>
          </>
        ) : (
          <>
            <p className="max-w-[60ch] text-muted">Nothing to review. Anything saved with the Chrome extension waits here until it’s added to the library.</p>
            <GetExtension empty />
          </>
        )}
      </div>
    </AppShell>
  );
}
