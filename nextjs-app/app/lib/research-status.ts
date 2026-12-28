/**
 * Where a Research brief stands, in four phases, for the status pill and the sidebar dot.
 * Worked out from the brief's latest turn (the original brief, or the newest follow-up):
 *
 *   working  searches are queued or running and none has finished yet
 *   partial  some came back (say Are.na) while others still wait (say Mobbin's hourly run)
 *   done     every search finished
 *   error    nothing is still running and at least one search failed
 */
import { MAC_CHECK_MINUTES, SOURCE_LABELS, sourceOf, type MobbinStatus, type ResearchSource } from './mobbin-types';

export type ResearchPhase = 'working' | 'partial' | 'done' | 'error';

export type StatusSearch = {
  key: string;
  source: ResearchSource;
  turnKey: string | null;
  status: MobbinStatus;
  stage: string | null;
  kept: number | null;
  error: string | null;
  requestedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
};

export type SourceLine = { source: ResearchSource; label: string; text: string; pending: boolean; failed: boolean };

export type BriefStatus = {
  id: string;
  title: string;
  phase: ResearchPhase;
  /** One line for the pill. */
  line: string;
  sources: SourceLine[];
  /** The newest step the searches reported, like “Reviewing 24 screens”. */
  lastEvent: string | null;
  /** Results from the latest turn. */
  found: number;
  /** When anything last happened; compared with when you last looked. */
  activityAt: string;
  /** Whether searches are running now or only queued, for how often to check back. */
  pending: 'running' | 'queued' | null;
};

const pending = (s: { status: MobbinStatus }) => s.status === 'queued' || s.status === 'running';

const SITE_STALE_MS = 10 * 60 * 1000;
/** Library, Are.na and museum searches the site should run now: queued, or claimed by a run that died. */
export const siteWaiting = (searches: { source: ResearchSource; status: MobbinStatus; startedAt: string | null }[]) =>
  searches.some(
    (s) =>
      s.source !== 'mobbin' &&
      (s.status === 'queued' || (s.status === 'running' && (!s.startedAt || Date.now() - Date.parse(s.startedAt) > SITE_STALE_MS))),
  );

/** The next hourly Mobbin check, as “4 PM” or “4:30 PM”. */
export function nextMobbinCheck(now = new Date()) {
  const next = new Date(now);
  next.setMinutes(Math.ceil((now.getMinutes() + 1) / MAC_CHECK_MINUTES) * MAC_CHECK_MINUTES, 0, 0);
  return next.toLocaleTimeString([], { hour: 'numeric', minute: next.getMinutes() ? '2-digit' : undefined });
}

const STAGE: Record<string, string> = { searching: 'searching', reviewing: 'reviewing', saving: 'saving' };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function briefStatus(b: {
  id: string;
  title: string;
  lastTurnKey: string | null;
  searches: StatusSearch[];
  results: { searchKey: string | null; source?: string | null }[];
  lastEvent: { at: string | null; text: string | null } | null;
  requestedAt: string | null;
  updatedAt: string;
}): BriefStatus {
  const turn = b.searches.filter((s) => (s.turnKey ?? null) === b.lastTurnKey);
  const keys = new Set(turn.map((s) => s.key));
  const inTurn = b.results.filter((r) => r.searchKey && keys.has(r.searchKey));
  const found = inTurn.length;
  const waiting = turn.filter(pending);
  const failed = turn.filter((s) => s.status === 'failed');
  const finished = turn.filter((s) => s.status === 'done');

  const phase: ResearchPhase = waiting.length
    ? finished.length || found
      ? 'partial'
      : 'working'
    : failed.length
      ? 'error'
      : 'done';

  const sources: SourceLine[] = (['library', 'arena', 'museum', 'mobbin'] as ResearchSource[])
    .map((source) => {
      const list = turn.filter((s) => s.source === source);
      if (!list.length) return null;
      const left = list.filter(pending);
      const bad = list.filter((s) => s.status === 'failed');
      const kept = inTurn.filter((r) => sourceOf(r.source) === source).length;
      let text: string;
      if (left.length) {
        const running = left.find((s) => s.status === 'running');
        text = running
          ? `${STAGE[running.stage ?? ''] ?? 'running'}${kept ? ` · ${kept} so far` : ''}`
          : source === 'mobbin'
            ? `waiting for the ${nextMobbinCheck()} run`
            : 'starting';
      } else if (bad.length === list.length) text = 'failed';
      else text = `${plural(kept, 'result')}${bad.length ? ` · ${bad.length} failed` : ''}`;
      return { source, label: SOURCE_LABELS[source], text, pending: left.length > 0, failed: bad.length > 0 };
    })
    .filter((x): x is SourceLine => Boolean(x));

  const line =
    phase === 'error'
      ? failed.length === turn.length
        ? 'Searches failed'
        : `${plural(failed.length, 'search', 'searches')} failed`
      : phase === 'done'
        ? found
          ? `${plural(found, 'result')} ready`
          : 'Finished, nothing new'
        : phase === 'partial'
          ? `${plural(found, 'result')} in · ${sources.find((s) => s.pending)?.label ?? 'more'} to come`
          : waiting.some((s) => s.status === 'running')
            ? 'Searching…'
            : waiting.every((s) => s.source === 'mobbin')
              ? `Mobbin runs at ${nextMobbinCheck()}`
              : 'Starting searches…';

  const times = [b.requestedAt, b.lastEvent?.at, ...turn.flatMap((s) => [s.requestedAt, s.startedAt, s.completedAt])].filter(
    (t): t is string => Boolean(t),
  );
  const activityAt = times.sort().at(-1) ?? b.updatedAt;

  const all = b.searches.filter(pending);
  return {
    id: b.id,
    title: b.title,
    phase,
    line,
    sources,
    lastEvent: b.lastEvent?.text ?? null,
    found,
    activityAt,
    pending: all.some((s) => s.status === 'running') ? 'running' : all.length ? 'queued' : null,
  };
}
