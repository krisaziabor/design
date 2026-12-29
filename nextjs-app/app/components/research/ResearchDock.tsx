'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from '@/app/components/shell/toast';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import IdeaCapture from '@/app/components/shell/IdeaCapture';
import PinnedIdeaCard from '@/app/components/shell/PinnedIdea';
import { DOCK_CARD } from '@/app/components/shell/dock';
import { FURTHER_TITLE } from '@/app/components/mobbin/MobbinThread';
import { LeapIcon } from '@/app/components/shell/LeapIcon';
import { clock, noteWhen } from '@/app/lib/notes';
import type { BriefStatus, ResearchPhase } from '@/app/lib/research-status';
import {
  closeDraft,
  dropPlanning,
  markSeen,
  onRefresh,
  removeChip,
  RESEARCH_RAN_EVENT,
  retryPlanning,
  sendDraft,
  setBriefs,
  setExtra,
  setFurther,
  topPhase,
  useResearch,
  visibleBriefs,
  type NoteChip,
  type Planning,
} from './store';

type DotPhase = ResearchPhase | 'planning';

const DOT: Record<DotPhase, string> = {
  planning: 'bg-muted motion-safe:animate-pulse',
  working: 'bg-muted motion-safe:animate-pulse',
  partial: 'bg-yellow-400',
  done: 'bg-green-500',
  error: 'bg-red-500',
};
const PHASE_LABEL: Record<DotPhase, string> = {
  planning: 'Planning',
  working: 'Searching',
  partial: 'Some results in',
  done: 'Ready',
  error: 'Something went wrong',
};

export function PhaseDot({ phase, className = '' }: { phase: DotPhase; className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block h-[7px] w-[7px] shrink-0 rounded-full ${DOT[phase]} ${className}`}
    />
  );
}

const card = DOCK_CARD;
const quiet =
  'rounded-box px-1.5 py-0.5 text-muted transition-colors duration-150 ease-out hover:bg-off-white-dark hover:text-ink';

/* ---------------------------------------------------------------- the list */

function PlanningRow({ p }: { p: Planning }) {
  return (
    <li className="flex gap-2.5 px-3 py-2.5">
      <PhaseDot phase={p.error ? 'error' : 'planning'} className="mt-[7px]" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-ink">{p.title}</p>
        <p className="text-muted">
          {p.error ?? 'Claude is reading the note and planning searches…'}
        </p>
        {p.error && (
          <div className="-ml-1.5 mt-1 flex gap-1">
            <button type="button" className={quiet} onClick={() => retryPlanning(p.tempId)}>
              Try again
            </button>
            <button type="button" className={quiet} onClick={() => dropPlanning(p.tempId)}>
              Dismiss
            </button>
          </div>
        )}
      </div>
    </li>
  );
}

function BriefRow({
  b,
  onOpen,
  closable,
}: {
  b: BriefStatus;
  onOpen: () => void;
  closable: boolean;
}) {
  const href = `/research?b=${encodeURIComponent(b.id)}`;
  return (
    <li className="group/row flex gap-2.5 px-3 py-2.5">
      <PhaseDot phase={b.phase} className="mt-[7px]" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <Link
            href={href}
            onClick={onOpen}
            className="min-w-0 flex-1 truncate text-ink hover:underline hover:decoration-hairline hover:underline-offset-2"
          >
            {b.title}
          </Link>
          <Link href={href} onClick={onOpen} className={`${quiet} -my-0.5 shrink-0`}>
            Open
          </Link>
          {closable && (
            <button
              type="button"
              onClick={() => markSeen(b.id, true)}
              aria-label={`Hide “${b.title}”`}
              title="Hide until something changes"
              className="-mr-1 shrink-0 px-1 text-muted opacity-0 transition-opacity duration-150 ease-out hover:text-ink focus-visible:opacity-100 group-hover/row:opacity-100 touch:opacity-100"
            >
              ×
            </button>
          )}
        </div>
        <p className={b.phase === 'error' ? 'text-red-600' : 'text-muted'}>{b.line}</p>
        {b.sources.length > 0 && (
          <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
            {b.sources.map((s) => (
              <React.Fragment key={s.source}>
                <dt className="text-muted">{s.label}</dt>
                <dd
                  className={`truncate ${s.failed && !s.pending ? 'text-red-600' : s.pending ? 'text-muted' : 'text-ink'}`}
                >
                  {s.text}
                </dd>
              </React.Fragment>
            ))}
          </dl>
        )}
        {b.lastEvent && b.phase !== 'done' && (
          <p className="mt-1.5 line-clamp-2 font-content italic text-muted">{b.lastEvent}</p>
        )}
      </div>
    </li>
  );
}

const ORDER: ResearchPhase[] = ['error', 'done', 'partial', 'working'];
const SUMMARY: Record<ResearchPhase, string> = {
  error: 'failed',
  done: 'ready',
  partial: 'partly in',
  working: 'searching',
};

/** Planning briefs, then the ones the pill shows. Shared by the pill and the sidebar dot. */
export function BriefList({
  onOpen,
  closable = true,
}: {
  onOpen?: () => void;
  closable?: boolean;
}) {
  const s = useResearch();
  const list = [...visibleBriefs(s)].sort(
    (a, b) => ORDER.indexOf(a.phase) - ORDER.indexOf(b.phase)
  );
  return (
    <ul className="divide-y divide-hairline">
      {s.planning.map((p) => (
        <PlanningRow key={p.tempId} p={p} />
      ))}
      {list.map((b) => (
        <BriefRow
          key={b.id}
          b={b}
          closable={closable}
          onOpen={() => {
            markSeen(b.id);
            onOpen?.();
          }}
        />
      ))}
    </ul>
  );
}

/* ---------------------------------------------------------------- the sidebar dot */

/** Next to Research in the sidebar: one dot for the brief most worth a look, details on hover. */
export function ResearchDot({ onNavigate }: { onNavigate?: () => void }) {
  const s = useResearch();
  const phase = topPhase(s);
  const ref = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const timer = useRef<number>();
  if (!phase) return null;
  const show = () => {
    window.clearTimeout(timer.current);
    const r = ref.current?.getBoundingClientRect();
    if (r) setAt({ x: r.right + 14, y: Math.max(12, r.top - 12) });
  };
  const hide = () => {
    timer.current = window.setTimeout(() => setAt(null), 120);
  };
  return (
    <span
      ref={ref}
      className="flex items-center p-1.5"
      onMouseEnter={show}
      onMouseLeave={hide}
      role="img"
      aria-label={`Research: ${PHASE_LABEL[phase].toLowerCase()}`}
    >
      <PhaseDot phase={phase} />
      {/* On the body: the sidebar's slide-in transform would clip a fixed card inside it. */}
      {createPortal(
        <AnimatePresence>
          {at && (
            <motion.div
              className={`fixed z-[61] w-[320px] text-[13px] leading-[1.45] ${card}`}
              style={{ left: at.x, top: at.y }}
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -4 }}
              transition={{ duration: DURATION.fast, ease: EASE_OUT }}
              onMouseEnter={show}
              onMouseLeave={hide}
            >
              <p className="px-3 pt-2.5 font-content italic text-muted">Research</p>
              <BriefList
                closable={false}
                onOpen={() => {
                  setAt(null);
                  onNavigate?.();
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </span>
  );
}

/* ---------------------------------------------------------------- the peek composer */

function Chip({ c, removable }: { c: NoteChip; removable: boolean }) {
  const sub = [
    c.text.trim() || null,
    c.region ? 'Marked area' : null,
    noteWhen({ time: c.time, end: c.end ?? null }),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <li className="group/chip flex items-center gap-2.5 rounded-[7px] bg-off-white-dark/70 p-1.5 pr-2">
      <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-[4px] bg-well">
        {c.thumb && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.thumb} alt="" className="h-full w-full object-cover" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ink">{c.title}</span>
        <span className="flex items-center gap-1.5 text-muted">
          {c.colors.length > 0 && (
            <span className="flex shrink-0 -space-x-0.5">
              {c.colors.slice(0, 5).map((hex) => (
                <span
                  key={hex}
                  className="h-2.5 w-2.5 rounded-full ring-1 ring-off-white"
                  style={{ background: hex }}
                />
              ))}
            </span>
          )}
          <span className="truncate">{sub || (c.kind === 'item' ? 'The whole item' : 'Note')}</span>
        </span>
      </span>
      {removable && (
        <button
          type="button"
          onClick={() => removeChip(c.itemId, c.key)}
          aria-label={`Remove “${c.title}”`}
          className="shrink-0 px-1 text-muted opacity-0 transition-opacity duration-150 ease-out hover:text-ink focus-visible:opacity-100 group-hover/chip:opacity-100 touch:opacity-100"
        >
          ×
        </button>
      )}
    </li>
  );
}

function Peek() {
  const { draft } = useResearch();
  const router = useRouter();
  const input = useRef<HTMLTextAreaElement>(null);
  const chips = draft?.chips;
  const count = chips?.length ?? 0;
  useEffect(() => {
    if (chips?.length) input.current?.focus({ preventScroll: true });
  }, [chips]);
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft?.extra]);

  async function send() {
    const id = await sendDraft();
    if (id)
      toast('Brief started', {
        description: 'Follow it from the corner of any page.',
        action: {
          label: 'Open',
          onClick: () => router.push(`/research?b=${encodeURIComponent(id)}`),
        },
      });
  }

  return (
    <AnimatePresence>
      {draft && (
        <motion.form
          key="peek"
          role="dialog"
          aria-label="New research brief"
          className={`pointer-events-auto w-full p-3 text-[13px] leading-[1.45] sm:w-[380px] ${card}`}
          initial={{ opacity: 0, y: 8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.98 }}
          transition={{ duration: DURATION.standard, ease: EASE_OUT }}
          style={{ transformOrigin: 'bottom right' }}
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              closeDraft();
            }
          }}
        >
          <div className="mb-2 flex items-baseline justify-between">
            <p className="font-content italic text-muted">
              {draft.further ? 'Go further from' : 'Research'}{' '}
              {count > 1 ? `these ${count}` : draft.chips[0].kind === 'note' ? 'this note' : draft.chips[0].region ? 'this area' : 'this item'}
            </p>
            <button
              type="button"
              onClick={closeDraft}
              aria-label="Cancel"
              title="Cancel  esc"
              className="-mr-1 px-1 text-[15px] leading-none text-muted transition-colors duration-150 ease-out hover:text-ink"
            >
              ×
            </button>
          </div>
          <ul className="flex flex-col gap-1.5">
            {draft.chips.map((c) => (
              <Chip key={`${c.itemId}:${c.key}`} c={c} removable={count > 1} />
            ))}
          </ul>
          <textarea
            ref={input}
            value={draft.extra}
            onChange={(e) => setExtra(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder="Anything else to look for? (optional)"
            aria-label="Anything else to look for"
            className="mt-2 block w-full resize-none bg-transparent px-0.5 py-1 text-[14px] placeholder:text-muted focus:outline-none"
          />
          <p className="mt-1 px-0.5 text-muted">
            {draft.further
              ? 'Claude looks at the picture, picks out three to five traits, and finds each one in other fields.'
              : 'Claude looks at the picture and searches for more references like it.'}
          </p>
          <div className="mt-2 flex items-center justify-between gap-3">
            <button
              type="button"
              aria-pressed={draft.further}
              onClick={() => setFurther(!draft.further)}
              title={FURTHER_TITLE}
              className={`-ml-1 flex h-7 min-w-0 items-center gap-1.5 rounded-full px-2.5 transition-colors duration-150 ease-out ${
                draft.further ? 'bg-off-white-dark text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              <LeapIcon />
              Go further
            </button>
            <button
              type="submit"
              className="flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-ink px-3 text-off-white transition-opacity duration-150 ease-out hover:opacity-85"
            >
              Send <span className="opacity-60">↵</span>
            </button>
          </div>
        </motion.form>
      )}
    </AnimatePresence>
  );
}

/* ---------------------------------------------------------------- the pill */

function Pill() {
  const s = useResearch();
  const list = visibleBriefs(s);
  const phase = topPhase(s);
  const [open, setOpen] = useState(false);
  const leave = useRef<number>();
  const total = list.length + s.planning.length;
  useEffect(() => {
    if (!total) setOpen(false);
  }, [total]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  if (!phase || !total) return null;

  const first: { title: string; line: string } = s.planning[0]
    ? { title: s.planning[0].title, line: s.planning[0].error ? 'Couldn’t start' : 'Planning…' }
    : { title: list[0].title, line: list[0].line };
  const hover = (v: boolean) => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    window.clearTimeout(leave.current);
    if (v) setOpen(true);
    else leave.current = window.setTimeout(() => setOpen(false), 180);
  };

  return (
    <div
      className="pointer-events-auto relative flex flex-col items-end"
      onMouseEnter={() => hover(true)}
      onMouseLeave={() => hover(false)}
    >
      <AnimatePresence>
        {open && (
          <motion.div
            key="list"
            className={`absolute bottom-full right-0 mb-2 max-h-[min(520px,70dvh)] w-[min(360px,calc(100vw-2rem))] overflow-y-auto text-[13px] leading-[1.45] ${card}`}
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            style={{ transformOrigin: 'bottom right' }}
          >
            <p className="px-3 pt-2.5 font-content italic text-muted">Research</p>
            <BriefList onOpen={() => setOpen(false)} />
          </motion.div>
        )}
      </AnimatePresence>
      <motion.button
        layout
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`flex h-8 max-w-[min(340px,calc(100vw-2rem))] items-center gap-2 rounded-full px-3 text-[13px] ${card}`}
        transition={{ duration: DURATION.standard, ease: EASE_OUT }}
      >
        {total > 1 ? (
          <span className="flex shrink-0 -space-x-0.5">
            {[
              ...s.planning.map((p) => (p.error ? 'error' : 'planning') as DotPhase),
              ...list.map((b) => b.phase),
            ]
              .slice(0, 3)
              .map((p, i) => (
                <PhaseDot key={i} phase={p} className="ring-2 ring-off-white" />
              ))}
          </span>
        ) : (
          <PhaseDot phase={phase} />
        )}
        <span className="truncate text-ink">{total > 1 ? `${total} briefs` : first.title}</span>
        <span className="shrink-0 text-muted">
          {total > 1
            ? [
                ...(s.planning.length ? [`${s.planning.length} planning`] : []),
                ...ORDER.map((p) => [p, list.filter((b) => b.phase === p).length] as const)
                  .filter(([, n]) => n)
                  .map(([p, n]) => `${n} ${SUMMARY[p]}`),
              ].join(' · ')
            : first.line}
        </span>
      </motion.button>
    </div>
  );
}

/* ---------------------------------------------------------------- the dock */

const inFlight = new Set<string>();

/**
 * Bottom right of every page: the idea card, the peek composer for sending notes to Research, and a pill
 * that follows briefs while they search. It also runs waiting library, Are.na and museum searches, so a brief
 * started anywhere keeps going without the Research page open.
 */
export default function ResearchDock() {
  const pathname = usePathname();
  const params = useSearchParams();
  const s = useResearch();
  const signedOut = useRef(false);
  const signin = pathname.startsWith('/signin');

  // Poll the status: quickly while something runs, slowly while it only waits for Mobbin.
  useEffect(() => {
    if (signin) return;
    let t: number | undefined;
    let alive = true;
    const runSite = (id: string) => {
      if (inFlight.has(id)) return;
      inFlight.add(id);
      fetch('/api/research/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ briefId: id }),
      })
        .then(async (res) => {
          if (!res.ok)
            toast.error((await res.json().catch(() => ({}))).error || 'The searches failed');
        })
        .catch(() => {})
        .finally(() => {
          inFlight.delete(id);
          window.dispatchEvent(new Event(RESEARCH_RAN_EVENT));
          tick();
        });
    };
    const tick = async () => {
      window.clearTimeout(t);
      if (!alive || signedOut.current) return;
      let delay = 60_000;
      if (!document.hidden) {
        try {
          const res = await fetch('/api/research/status', { cache: 'no-store' });
          if (res.status === 401) {
            signedOut.current = true;
            return;
          }
          if (res.ok) {
            const j: { briefs: BriefStatus[]; siteWaiting: string[] } = await res.json();
            setBriefs(j.briefs);
            j.siteWaiting.forEach(runSite);
            delay =
              j.briefs.some((b) => b.pending === 'running') || inFlight.size
                ? 4000
                : j.briefs.some((b) => b.pending)
                  ? 20_000
                  : 60_000;
          }
        } catch {}
      }
      if (alive) t = window.setTimeout(tick, delay);
    };
    onRefresh(() => tick());
    tick();
    const onVisible = () => !document.hidden && tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      window.clearTimeout(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [signin]);

  // Looking at a brief on Research counts as seeing it.
  const viewing = pathname.startsWith('/research') ? params.get('b') : null;
  useEffect(() => {
    if (viewing) markSeen(viewing);
  }, [viewing, s.briefs]);

  if (signin) return null;
  const onResearch = pathname.startsWith('/research');
  return (
    <div
      className={`pointer-events-none fixed left-4 right-4 z-[58] flex flex-col items-end gap-2 sm:left-auto ${
        // On localhost the Agentation toolbar sits in this corner; stay clear of it.
        process.env.NODE_ENV === 'development' ? 'bottom-[76px]' : 'bottom-4'
      }`}
    >
      <PinnedIdeaCard />
      <IdeaCapture />
      <Peek />
      {!onResearch && <Pill />}
    </div>
  );
}
