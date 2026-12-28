'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import {
  isPending,
  MAC_CHECK_MINUTES,
  RESEARCH_SOURCES,
  SOURCE_LABELS,
  sourceList,
  type BriefStart,
  type FeedbackRating,
  type MobbinBrief,
  type MobbinEvent,
  type MobbinPlatform,
  type MobbinPlatformHint,
  type MobbinResult,
  type MobbinSearch,
  type ResearchSource,
} from '@/app/lib/mobbin-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { Lightbox, ResultGrid } from './MobbinResults';

/** “iOS” / “Web” for Mobbin searches, otherwise the source; a leap says so. */
const where = (s: { source: ResearchSource; platform: MobbinPlatform; leap: boolean }) =>
  `${s.source !== 'mobbin' ? SOURCE_LABELS[s.source] : s.platform === 'ios' ? 'iOS' : 'Web'}${s.leap ? ' · Leap' : ''}`;
/** The library holds items, the museums objects; Are.na has finds, Mobbin has screens. */
const UNIT: Record<ResearchSource, string> = { library: 'item', mobbin: 'screen', arena: 'find', museum: 'object' };
const unit = (source: ResearchSource, n: number) => `${UNIT[source]}${n === 1 ? '' : 's'}`;
const inSource = (source: ResearchSource) => (source === 'museum' ? 'the museums' : source === 'library' ? 'the library' : SOURCE_LABELS[source]);

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/** The hourly Mobbin task fires at 7 past (cloud tasks can start a few minutes late). */
const CHECK_OFFSET_MS = 7 * 60_000;
function nextCheck(now = Date.now()) {
  const step = MAC_CHECK_MINUTES * 60_000;
  return new Date(Math.ceil((now - CHECK_OFFSET_MS) / step) * step + CHECK_OFFSET_MS);
}

function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}

/* ───────────────────────── Thread ───────────────────────── */

type Turn = { key: string | null; text: string; at: string | null; searches: MobbinSearch[] };

export function Thread({
  b,
  planning,
  onSave,
  onSearch,
  onFeedback,
  onRetryFailed,
}: {
  b: MobbinBrief;
  /** A follow-up Claude is planning right now. */
  planning: string | null;
  onSave: (r: MobbinResult) => void;
  onSearch: (s: MobbinSearch, action: 'more' | 'retry' | 'remove') => void;
  onFeedback: (turnKey: string | null, rating: FeedbackRating) => void;
  /** Queue this turn's failed searches again. */
  onRetryFailed: (turnKey: string | null) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  // Result sections folded away, by search key. Reset per brief.
  const [folded, setFolded] = useState<Set<string>>(() => new Set());
  useEffect(() => setFolded(new Set()), [b.id]);
  const fold = (keys: string[], v: boolean) =>
    setFolded((cur) => {
      const next = new Set(cur);
      keys.forEach((k) => (v ? next.add(k) : next.delete(k)));
      return next;
    });

  const turns: Turn[] = useMemo(() => {
    const known = new Set(b.turns.map((t) => t.key));
    return [
      { key: null, text: b.brief, at: b.createdAt, searches: b.searches.filter((s) => !s.turnKey || !known.has(s.turnKey)) },
      ...b.turns.map((t) => ({ key: t.key, text: t.text, at: t.at, searches: b.searches.filter((s) => s.turnKey === t.key) })),
    ];
  }, [b]);

  // Results in thread order, so the enlarged view steps through them as laid out.
  const ordered = useMemo(() => turns.flatMap((t) => t.searches.flatMap((s) => b.results.filter((r) => r.searchKey === s.key))), [turns, b.results]);
  const anyPending = b.searches.some(isPending);
  // Searches are claimed several at a time. Mobbin's task then runs them in order, so only its
  // first is live; the site runs a few side by side, and those have a stage.
  const firstMobbin = b.searches.find((s) => s.source === 'mobbin' && s.status === 'running')?.key;
  const active = useMemo(
    () => new Set(b.searches.filter((s) => s.status === 'running' && (s.source === 'mobbin' ? s.key === firstMobbin : s.stage)).map((s) => s.key)),
    [b.searches, firstMobbin],
  );

  const showSummary = Boolean(b.summary && !anyPending && !planning);

  return (
    <div className="flex flex-col gap-10">
      {turns.map((t, i) => (
        <TurnView
          key={t.key ?? 'brief'}
          turn={t}
          b={b}
          // Brief-level activity (pick-ups, summaries) shows under the latest turn.
          events={b.events.filter((e) => (e.searchKey ? t.searches.some((s) => s.key === e.searchKey) : i === turns.length - 1))}
          active={active}
          // The response (an overview of everything found) answers the latest turn.
          summary={i === turns.length - 1 && showSummary ? b.summary : null}
          folded={folded}
          onFold={fold}
          onOpen={setOpen}
          onSave={onSave}
          onSearch={onSearch}
          onFeedback={onFeedback}
          onRetryFailed={() => onRetryFailed(t.key)}
        />
      ))}

      {planning && (
        <div className="flex flex-col gap-4">
          <UserMessage text={planning} />
          <p className="text-shimmer">Planning more searches</p>
        </div>
      )}

      <Lightbox results={ordered} searches={b.searches} openKey={open} setOpenKey={setOpen} onSave={onSave} />
    </div>
  );
}

export function UserMessage({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 420;
  return (
    <div className="ml-auto max-w-[88%] rounded-[14px] bg-off-white-dark px-4 py-3 text-[15px] leading-[1.55]">
      <p className={`whitespace-pre-line ${long && !expanded ? 'line-clamp-6' : ''}`}>{text}</p>
      {long && (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="mt-1 text-muted transition-colors duration-150 ease-out hover:text-ink">
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  );
}

/** The pictures a brief started from, above its words; each leads back to its item. */
function StartPictures({ from }: { from: BriefStart[] }) {
  return (
    <div className="-mb-3 flex flex-wrap justify-end gap-2">
      {from.map((f) => {
        const label = `${f.area ? 'An area of ' : ''}“${f.title}”`;
        const picture = (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={f.src}
            alt={label}
            className="h-32 max-w-[260px] rounded-[8px] bg-well object-cover object-top shadow-[0_0_0_1px_rgba(0,0,0,0.06)]"
            style={{ aspectRatio: f.aspect }}
          />
        );
        return f.itemId ? (
          <Link key={f.key} href={`/elements/${f.itemId}`} title={label} className="transition-opacity duration-150 ease-out hover:opacity-85">
            {picture}
          </Link>
        ) : (
          <span key={f.key}>{picture}</span>
        );
      })}
    </div>
  );
}

function TurnView({
  turn,
  b,
  events,
  active,
  summary,
  folded,
  onFold,
  onOpen,
  onSave,
  onSearch,
  onFeedback,
  onRetryFailed,
}: {
  turn: Turn;
  b: MobbinBrief;
  events: MobbinEvent[];
  /** Keys of the searches being worked on right now. */
  active: Set<string>;
  summary: string | null;
  folded: Set<string>;
  onFold: (keys: string[], folded: boolean) => void;
  onOpen: (key: string) => void;
  onSave: (r: MobbinResult) => void;
  onSearch: (s: MobbinSearch, action: 'more' | 'retry' | 'remove') => void;
  onFeedback: (turnKey: string | null, rating: FeedbackRating) => void;
  /** Queue this turn's failed searches again. */
  onRetryFailed: () => void;
}) {
  const searches = turn.searches;
  const landed = b.results.filter((r) => searches.some((s) => s.key === r.searchKey)).length;
  const given = b.feedback.filter((f) => f.turnKey === turn.key);
  const pending = searches.filter(isPending);
  const rateable = landed > 0 && pending.length === 0;
  const failed = searches.filter((s) => s.status === 'failed').length;
  const done = searches.filter((s) => s.status === 'done').length;
  const withResults = searches.filter((s) => b.results.some((r) => r.searchKey === s.key)).map((s) => s.key);
  const allFolded = withResults.length > 0 && withResults.every((k) => folded.has(k));
  const groups = byTrait(searches);
  const planId = `plan-${turn.key ?? 'brief'}`;
  const [flash, setFlash] = useState<string | null>(null);

  // A search phrase in the plan jumps down to its results (opening them if folded).
  const jump = (key: string) => {
    onFold([key], false);
    requestAnimationFrame(() => document.getElementById(`search-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    setFlash(key);
    window.setTimeout(() => setFlash((f) => (f === key ? null : f)), 1200);
  };

  return (
    <section className="flex flex-col gap-5">
      {turn.key === null && b.from.length > 0 && <StartPictures from={b.from} />}
      <UserMessage text={turn.text} />

      {searches.length > 0 && (
        <div id={planId} className="flex scroll-mt-4 flex-col gap-3">
          <div className="flex items-baseline justify-between gap-4">
            <p className="text-muted">
              {plannedText(searches)}
              {pending.length > 0 && done > 0 && <span className="tabular-nums"> · {done} of {searches.length} done</span>}
            </p>
            {failed > 1 && (
              <button type="button" onClick={onRetryFailed} className="shrink-0 rounded-box px-1.5 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.03] hover:text-ink">
                Retry {failed} failed
              </button>
            )}
          </div>
          <ol className="flex flex-col">
            {groups.map((g) => {
              const rows = g.searches.map((s) => (
                <PlanRow
                  key={s.key}
                  s={s}
                  upNext={s.status === 'running' && !active.has(s.key)}
                  results={b.results.filter((r) => r.searchKey === s.key).length}
                  onJump={() => jump(s.key)}
                  onAction={(a) => onSearch(s, a)}
                />
              ));
              if (!g.trait) return <React.Fragment key={g.key}>{rows}</React.Fragment>;
              return (
                <li key={g.key} className="border-t border-hairline py-2 first:border-t-0 first:pt-0">
                  <p>{g.trait}</p>
                  <ol className="flex flex-col">{rows}</ol>
                </li>
              );
            })}
          </ol>
          <LiveStatus searches={searches} active={active} />
          <Activity events={events} />
        </div>
      )}

      {/* Prompt, thinking, then the response; the per-search breakdowns follow it. */}
      <AnimatePresence initial={false}>
        {summary && (
          <motion.div
            key="summary"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: DURATION.standard, ease: EASE_OUT }}
          >
            <p className="whitespace-pre-line font-content text-[16px] leading-[1.6]">{summary}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {rateable && <FeedbackRow top given={given} onRate={(r) => onFeedback(turn.key, r)} />}

      {withResults.length > 1 && (
        <div className="-mb-2 mt-2 flex items-baseline justify-between gap-4">
          <p className="font-content italic text-muted">{groups.some((g) => g.trait) ? 'By trait' : 'By search'}</p>
          <button
            type="button"
            onClick={() => onFold(withResults, !allFolded)}
            className="shrink-0 rounded-box px-1.5 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.03] hover:text-ink"
          >
            {allFolded ? 'Expand all' : 'Collapse all'}
          </button>
        </div>
      )}

      {groups.map((g) => {
        const sections = g.searches.map((s) => (
          <SearchResults
            key={s.key}
            s={s}
            results={b.results.filter((r) => r.searchKey === s.key)}
            folded={folded.has(s.key)}
            flash={flash === s.key}
            nested={Boolean(g.trait)}
            onFold={(v) => onFold([s.key], v)}
            onBack={() => document.getElementById(planId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            onOpen={onOpen}
            onSave={onSave}
          />
        ));
        if (!g.trait) return <React.Fragment key={g.key}>{sections}</React.Fragment>;
        if (!g.searches.some((s) => withResults.includes(s.key) || s.stage === 'saving')) return null;
        return (
          <div key={g.key} className="flex flex-col gap-4">
            <h3 className="border-b border-hairline pb-2 font-content text-[17px] leading-[1.4]">{g.trait}</h3>
            {sections}
          </div>
        );
      })}

      {/* Asked again at the end only if it wasn't answered at the top. */}
      {rateable && !given.length && withResults.length > 1 && <FeedbackRow given={given} onRate={(r) => onFeedback(turn.key, r)} />}
    </section>
  );
}

/** Searches in plan order, the ones following the same trait gathered under it. */
function byTrait(searches: MobbinSearch[]) {
  const groups: { key: string; trait: string | null; searches: MobbinSearch[] }[] = [];
  for (const s of searches) {
    const last = s.trait ? groups.find((g) => g.trait === s.trait) : groups[groups.length - 1];
    if (last && last.trait === s.trait) last.searches.push(s);
    else groups.push({ key: s.key, trait: s.trait, searches: [s] });
  }
  return groups;
}

/** What one search found, folding under its query. `nested` when it sits under a trait. */
function SearchResults({
  s,
  results,
  folded,
  flash,
  nested,
  onFold,
  onBack,
  onOpen,
  onSave,
}: {
  s: MobbinSearch;
  results: MobbinResult[];
  folded: boolean;
  flash: boolean;
  nested: boolean;
  onFold: (folded: boolean) => void;
  onBack: () => void;
  onOpen: (key: string) => void;
  onSave: (r: MobbinResult) => void;
}) {
  const incoming = s.stage === 'saving' && s.found != null ? Math.max(0, Math.min(3, s.found - (s.skipped ?? 0) - results.length)) : 0;
  if (!results.length && !incoming && !s.takeaway) return null;
  const Heading = nested ? 'h4' : 'h3';
  return (
    <div id={`search-${s.key}`} className="flex scroll-mt-4 flex-col gap-3">
      <div className={`group/head flex items-baseline gap-3 ${nested ? '' : 'border-b border-hairline pb-2'}`}>
        <button type="button" onClick={() => onFold(!folded)} aria-expanded={!folded} className="flex min-w-0 flex-1 items-baseline gap-2 text-left">
          <motion.span
            animate={{ rotate: folded ? 0 : 90 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            className="inline-block w-2 shrink-0 text-muted"
            aria-hidden
          >
            ›
          </motion.span>
          <Heading className={`min-w-0 truncate transition-colors duration-500 ease-out ${flash ? 'text-yellow-500' : ''}`}>
            {s.query}
            <span className="ml-2 text-muted">{where(s)}</span>
          </Heading>
        </button>
        <button
          type="button"
          onClick={onBack}
          className="shrink-0 rounded-box px-1.5 text-muted transition-opacity duration-150 ease-out hover:text-ink focus-visible:opacity-100 group-hover/head:opacity-100 can-hover:opacity-0"
          aria-label="Back to the searches"
          title="Back to the searches"
        >
          ↑
        </button>
        <span className="shrink-0 tabular-nums text-muted">{results.length}</span>
      </div>
      <AnimatePresence initial={false}>
        {!folded && (
          <motion.div
            key="grid"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: DURATION.standard, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            {s.takeaway && <p className="max-w-[720px] pb-4 font-content text-[16px] leading-[1.6]">{s.takeaway}</p>}
            <ResultGrid results={results} platform={s.platform} small={nested || s.source === 'museum' || s.source === 'library'} incoming={incoming} onOpen={onOpen} onSave={onSave} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function StatusIcon({ s, upNext }: { s: MobbinSearch; upNext?: boolean }) {
  const box = 'mt-[3px] flex h-4 w-4 shrink-0 items-center justify-center';
  if (s.status === 'running' && !upNext) return <span className={box}><span className="spinner" /></span>;
  if (s.status === 'done')
    return (
      <span className={`${box} text-ink`} aria-label="Done">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
          <path d="M2.5 6.2 5 8.5l4.5-5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  if (s.status === 'stopped')
    return (
      <span className={`${box} text-muted`} aria-label="Stopped">
        <span className="h-[8px] w-[8px] rounded-[2px] bg-current" />
      </span>
    );
  if (s.status === 'failed')
    return (
      <span className={`${box} text-ink`} aria-label="Failed">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
          <path d="M3.5 3.5l5 5M8.5 3.5l-5 5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </span>
    );
  return (
    <span className={box} aria-label="Queued">
      <span className="h-[11px] w-[11px] rounded-full border border-black/25" />
    </span>
  );
}

const RATINGS: { value: FeedbackRating; label: string }[] = [
  { value: 'good', label: 'Useful' },
  { value: 'mixed', label: 'Mixed' },
  { value: 'poor', label: 'Not useful' },
];

/** How were these results? Ratings and comments are kept and shape later planning. */
function FeedbackRow({ given, onRate, top = false }: { given: MobbinBrief['feedback']; onRate: (r: FeedbackRating) => void; top?: boolean }) {
  const last = given[given.length - 1];
  return (
    <div className={`flex flex-col gap-1.5 border-hairline ${top ? (last ? '' : 'rounded-[8px] border px-3 py-2') : 'border-t pt-3'}`}>
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
        <span className={`mr-1.5 ${last ? 'text-muted' : `text-ink ${top ? 'w-full sm:w-auto' : ''}`}`}>{last ? 'Feedback' : 'How were these results?'}</span>
        {!last && top && <span className="mr-auto hidden text-muted sm:inline">The answer shapes the next brief’s searches.</span>}
        {RATINGS.map((r) => (
          <button
            key={r.value}
            type="button"
            onClick={() => onRate(r.value)}
            aria-pressed={last?.rating === r.value}
            className={`h-7 rounded-full px-2.5 transition-colors duration-150 ease-out ${
              last?.rating === r.value ? 'bg-off-white-dark text-ink' : 'text-muted hover:bg-black/[0.03] hover:text-ink'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>
      {given
        .filter((f) => f.text)
        .map((f) => (
          <p key={f.key} className="font-content italic text-muted">
            “{f.text}”
          </p>
        ))}
    </div>
  );
}

function plannedText(searches: MobbinSearch[]) {
  const n = searches.length;
  const traits = new Set(searches.map((s) => s.trait).filter(Boolean)).size;
  const on = sourceList(searches.map((s) => s.source));
  if (traits) return `Read ${traits} ${traits === 1 ? 'trait' : 'traits'} in the reference and planned ${n} ${n === 1 ? 'search' : 'searches'} across ${on}`;
  return `Planned ${n} ${n === 1 ? 'search' : 'searches'} ${/^(museums|the library)/.test(on) ? 'in' : 'on'} ${on}`;
}

function stageText(s: MobbinSearch, landed: number) {
  if (s.status === 'queued') return 'Queued';
  if (s.status === 'failed') return 'Failed';
  if (s.status === 'stopped') return landed ? `Stopped · ${landed} ${unit(s.source, landed)}` : 'Stopped';
  if (s.status === 'done') {
    const kept = s.kept ?? landed;
    return `${kept} ${unit(s.source, kept)}${s.skipped ? ` · ${s.skipped} set aside` : ''}`;
  }
  if (s.stage === 'reviewing') return `Reviewing ${s.found ?? ''} ${unit(s.source, 2)}`.replace('  ', ' ');
  if (s.stage === 'saving') {
    const total = s.found != null ? s.found - (s.skipped ?? 0) : null;
    return total != null ? `Saving ${landed} of ${total}` : `Saving ${landed}`;
  }
  return `Searching ${inSource(s.source)}`;
}

function PlanRow({
  s,
  upNext,
  results,
  onJump,
  onAction,
}: {
  s: MobbinSearch;
  upNext: boolean;
  results: number;
  onJump: () => void;
  onAction: (a: 'more' | 'retry' | 'remove') => void;
}) {
  const running = s.status === 'running' && !upNext;
  const btn = 'rounded-box px-1.5 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.03] hover:text-ink';
  return (
    <li className="group/row flex gap-2.5 py-1.5">
      <StatusIcon s={s} upNext={upNext} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-4">
          <p className={`min-w-0 ${s.status === 'queued' || s.status === 'stopped' || upNext ? 'text-ink/70' : 'text-ink'}`}>
            {results > 0 ? (
              <button
                type="button"
                onClick={onJump}
                title="Go to these results"
                className="text-left underline decoration-transparent underline-offset-[3px] transition-colors duration-150 ease-out hover:decoration-black/30"
              >
                {s.query}
              </button>
            ) : (
              s.query
            )}
            <span className="ml-2 text-muted">{where(s)}</span>
          </p>
          <span className="flex shrink-0 items-baseline gap-1">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={`${s.status}-${s.stage}-${upNext}-${running ? results : ''}`}
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: DURATION.fast, ease: EASE_OUT }}
                className={`tabular-nums ${running ? 'text-shimmer' : s.status === 'failed' ? 'text-ink' : 'text-muted'}`}
              >
                {upNext ? 'Up next' : stageText(s, results)}
              </motion.span>
            </AnimatePresence>
            {(s.status === 'failed' || s.status === 'stopped') && (
              <button type="button" onClick={() => onAction('retry')} className={btn}>
                {s.status === 'stopped' ? 'Run' : 'Retry'}
              </button>
            )}
            {s.status === 'done' && (
              <button type="button" onClick={() => onAction('more')} className={`${btn} transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100 can-hover:opacity-0`}>
                More
              </button>
            )}
            {(s.status === 'queued' || s.status === 'failed' || s.status === 'stopped') && results === 0 && (
              <button
                type="button"
                onClick={() => onAction('remove')}
                className={`${btn} transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100 can-hover:opacity-0`}
                aria-label={`Remove search “${s.query}”`}
              >
                Remove
              </button>
            )}
          </span>
        </div>
        {s.why && <p className="font-content italic text-muted">{s.why}</p>}
        {s.status === 'failed' && s.error && <p className="line-clamp-2 break-words text-muted">{s.error}</p>}
      </div>
    </li>
  );
}

/** One line saying what's happening right now, or what we're waiting on. */
function LiveStatus({ searches, active: activeKeys }: { searches: MobbinSearch[]; active: Set<string> }) {
  const now = useNow(15_000);
  const live = searches.filter((s) => activeKeys.has(s.key));
  const active = live[0];
  const claimed = searches.filter((s) => s.status === 'running');
  const queued = searches.filter((s) => s.status === 'queued');
  if (!claimed.length && !queued.length) return null;

  let text: string;
  let hint: string | null = null;
  if (live.length > 1) {
    text = `Working on ${live.length} searches at once`;
  } else if (active) {
    const q = `“${active.query}”`;
    const things = unit(active.source, 2);
    if (active.stage === 'reviewing') text = `Looking through ${active.found ?? 'the'} ${things} for ${q} and noting what fits`;
    else if (active.stage === 'saving') text = `Saving the ${things} that fit ${q}`;
    else if (active.source === 'library') text = `Looking through the whole library for ${q}`;
    else text = `Searching ${inSource(active.source)} for ${q}${active.source === 'arena' ? ' and the channels it lives in' : ''}`;
  } else if (claimed.length) {
    text = 'Working through the searches';
  } else if (queued.some((s) => s.source !== 'mobbin')) {
    text = `Starting the ${queued.some((s) => s.source === 'library') ? 'library' : queued.some((s) => s.source === 'arena') ? 'Are.na' : 'museum'} searches`;
  } else {
    const oldest = Math.min(...queued.map((s) => (s.requestedAt ? new Date(s.requestedAt).getTime() : now)));
    text = `Mobbin searches run hourly · next check around ${time(nextCheck(now).toISOString())}`;
    if ((now - oldest) / 60_000 > MAC_CHECK_MINUTES + 15) {
      hint = 'They haven’t been picked up yet. Check the Mobbin research task in Claude, or press Run now there.';
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <AnimatePresence mode="wait" initial={false}>
        <motion.p
          key={text}
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -3 }}
          transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          className="text-shimmer"
        >
          {text}
        </motion.p>
      </AnimatePresence>
      {hint && <p className="text-muted">{hint}</p>}
    </div>
  );
}

function Activity({ events }: { events: MobbinEvent[] }) {
  const [open, setOpen] = useState(false);
  if (!events.length) return null;
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex items-center gap-1 text-muted transition-colors duration-150 ease-out hover:text-ink"
      >
        <motion.span animate={{ rotate: open ? 90 : 0 }} transition={{ duration: DURATION.fast, ease: EASE_OUT }} className="inline-block" aria-hidden>
          ›
        </motion.span>
        Activity <span className="tabular-nums text-black/30">{events.length}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ol
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: DURATION.standard, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            <div className="ml-[5px] mt-2 flex flex-col gap-1.5 border-l border-hairline pl-4">
              {events.map((e) => (
                <li key={e.key} className="grid grid-cols-[64px_minmax(0,1fr)] gap-2">
                  <span className="tabular-nums text-black/35">{time(e.at)}</span>
                  <span className="text-muted">{e.text}</span>
                </li>
              ))}
            </div>
          </motion.ol>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ───────────────────────── Composer ───────────────────────── */

export const FURTHER_TITLE = 'Break the reference into traits, and find each one in other fields and centuries';

/** A hop from one dot to another. */
export function LeapIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden>
      <path d="M2 7C2.6 1.6 9.4 1.6 10 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="2" cy="9.4" r="1.5" fill="currentColor" />
      <circle cx="10" cy="9.4" r="1.5" fill="currentColor" />
    </svg>
  );
}

export function Composer({
  mode,
  busy,
  onSubmit,
  inputRef,
  running,
  onStop,
  onMore,
  onFurther,
  onLibrary,
}: {
  mode: 'new' | 'follow-up';
  busy: boolean;
  onSubmit: (text: string, platform: MobbinPlatformHint, sources: ResearchSource[], further: boolean) => Promise<boolean>;
  inputRef: React.RefObject<HTMLTextAreaElement>;
  /** Searches are queued or running: with nothing typed, the send button becomes Stop. */
  running?: boolean;
  onStop?: () => void;
  /** Re-run every finished search for screens not seen yet. */
  onMore?: () => void;
  /** Plan by trait, looking in other fields; anything typed steers it. */
  onFurther?: (text: string) => Promise<boolean>;
  /** Search only the library; offered on a brief that hasn't. */
  onLibrary?: (text: string) => Promise<boolean>;
}) {
  const [value, setValue] = useState('');
  const [platform, setPlatform] = useState<MobbinPlatformHint>('any');
  const [further, setFurther] = useState(false);
  // All on: Claude decides per search. Turn some off to keep a brief to the rest.
  const [sources, setSources] = useState<ResearchSource[]>(RESEARCH_SOURCES);
  const isOn = (x: ResearchSource) => sources.includes(x) || (further && x === 'museum');
  const toggleSource = (x: ResearchSource) =>
    setSources((list) =>
      list.includes(x)
        ? list.length > 1
          ? list.filter((y) => y !== x)
          : list
        : RESEARCH_SOURCES.filter((y) => y === x || list.includes(y)),
    );
  const ready = value.trim().length >= 2 && !busy;
  const showStop = Boolean(running && onStop && !busy && !value.trim());

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 260)}px`;
  }, [value, inputRef]);

  async function go() {
    if (!ready) return;
    const text = value.trim();
    setValue('');
    const ok = await onSubmit(text, platform, sources, further);
    if (!ok) setValue(text);
  }

  /** A follow-up from one of the buttons, steered by anything typed. */
  async function press(send?: (text: string) => Promise<boolean>) {
    if (!send || busy) return;
    const text = value.trim();
    setValue('');
    const ok = await send(text);
    if (!ok) setValue(text);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
      className="rounded-[16px] border border-black/[0.09] bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.12)] transition-[border-color] duration-150 ease-out focus-within:border-black/[0.18]"
    >
      <textarea
        ref={inputRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            go();
          }
        }}
        rows={mode === 'new' ? 3 : 1}
        maxLength={4000}
        placeholder={
          mode === 'new'
            ? 'Describe the design problem. Claude decides where to look and plans the searches.'
            : 'Ask for something else to look at…'
        }
        aria-label={mode === 'new' ? 'Brief' : 'Follow-up'}
        className="block w-full resize-none bg-transparent px-4 pt-3.5 text-[15px] leading-[1.55] placeholder:text-muted focus:outline-none"
      />
      <div className="flex items-center justify-between gap-3 px-3 pb-2.5 pt-1">
        {mode === 'new' ? (
          <div className="flex min-w-0 flex-wrap items-center gap-0.5">
            <div role="group" aria-label="Sources" className="flex flex-wrap items-center gap-0.5">
              {RESEARCH_SOURCES.map((x) => (
                <button
                  key={x}
                  type="button"
                  aria-pressed={isOn(x)}
                  onClick={() => toggleSource(x)}
                  disabled={further && x === 'museum'}
                  title={x === 'library' ? 'Start from what’s already saved, then look elsewhere' : further && x === 'museum' ? 'Going further always looks in museums' : sources.length > 1 ? 'Claude decides which to use for each search' : undefined}
                  className={`flex h-7 items-center gap-1.5 rounded-full px-2.5 transition-colors duration-150 ease-out ${
                    isOn(x) ? 'bg-off-white-dark text-ink' : 'text-muted hover:text-ink'
                  }`}
                >
                  <span
                    aria-hidden
                    className={`h-[7px] w-[7px] rounded-full border transition-colors duration-150 ease-out ${
                      isOn(x) ? 'border-ink bg-ink' : 'border-black/30'
                    }`}
                  />
                  {SOURCE_LABELS[x]}
                </button>
              ))}
            </div>
            {sources.includes('mobbin') && (
              <>
                <span className="mx-1.5 hidden h-3.5 w-px bg-hairline sm:block" aria-hidden />
                <div role="radiogroup" aria-label="Mobbin platform" className="flex items-center gap-0.5">
                  {(['any', 'ios', 'web'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      role="radio"
                      aria-checked={platform === p}
                      onClick={() => setPlatform(p)}
                      className={`h-7 rounded-full px-2.5 transition-colors duration-150 ease-out ${
                        platform === p ? 'bg-off-white-dark text-ink' : 'text-muted hover:text-ink'
                      }`}
                    >
                      {p === 'any' ? 'iOS or web' : p === 'ios' ? 'iOS' : 'Web'}
                    </button>
                  ))}
                </div>
              </>
            )}
            <span className="mx-1.5 hidden h-3.5 w-px bg-hairline sm:block" aria-hidden />
            <button
              type="button"
              aria-pressed={further}
              onClick={() => setFurther((v) => !v)}
              title={FURTHER_TITLE}
              className={`flex h-7 items-center gap-1.5 rounded-full px-2.5 transition-colors duration-150 ease-out ${
                further ? 'bg-off-white-dark text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              <LeapIcon />
              Go further
            </button>
          </div>
        ) : (
          <div className="flex min-w-0 flex-wrap items-center gap-0.5">
            {onMore && (
              <button
                type="button"
                onClick={onMore}
                disabled={running}
                title={running ? 'Available once these searches finish' : 'Run every search again for screens not shown yet'}
                className="flex h-7 items-center gap-1.5 rounded-full px-2.5 text-muted transition-colors duration-150 ease-out hover:bg-off-white-dark hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                  <path d="M10 6a4 4 0 1 1-1.2-2.85M10 1.8v2.4H7.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                More results
              </button>
            )}
            {onFurther && (
              <button
                type="button"
                onClick={() => press(onFurther)}
                disabled={running || busy}
                title={running ? 'Available once these searches finish' : FURTHER_TITLE}
                className="flex h-7 items-center gap-1.5 rounded-full px-2.5 text-muted transition-colors duration-150 ease-out hover:bg-off-white-dark hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
              >
                <LeapIcon />
                Go further
              </button>
            )}
            {onLibrary && (
              <button
                type="button"
                onClick={() => press(onLibrary)}
                disabled={running || busy}
                title={running ? 'Available once these searches finish' : 'Find what’s already saved that fits this brief'}
                className="flex h-7 items-center gap-1.5 rounded-full px-2.5 text-muted transition-colors duration-150 ease-out hover:bg-off-white-dark hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                  <path d="M1.8 1.8h3.4v3.4H1.8zM6.8 1.8h3.4v5H6.8zM1.8 6.8h3.4v3.4H1.8zM6.8 8.4h3.4v1.8H6.8z" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
                </svg>
                Look in the library
              </button>
            )}
          </div>
        )}
        <AnimatePresence mode="popLayout" initial={false}>
          {showStop ? (
            <motion.button
              key="stop"
              type="button"
              onClick={onStop}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: DURATION.fast, ease: EASE_OUT }}
              aria-label="Stop searches"
              title="Stop these searches. Screens already saved stay."
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-off-white active:scale-[0.96]"
            >
              <span className="h-[10px] w-[10px] rounded-[2px] bg-current" />
            </motion.button>
          ) : (
            <motion.button
              key="send"
              type="submit"
              disabled={!ready}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: DURATION.fast, ease: EASE_OUT }}
              aria-label={mode === 'new' ? 'Plan searches' : 'Send follow-up'}
              title="Enter"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-off-white active:scale-[0.96] disabled:opacity-25"
            >
              {busy ? (
                <span className="spinner !border-white/30 !border-t-white" />
              ) : (
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                  <path d="M7 11.5v-9M3 6.5l4-4 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </form>
  );
}

export function useAutoScroll(dep: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Follow new content only when already near the bottom.
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 240) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [dep]);
  return ref;
}
