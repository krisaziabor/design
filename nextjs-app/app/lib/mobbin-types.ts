export type MobbinPlatform = 'ios' | 'web';
/**
 * Where a search runs: this library, Mobbin (product screens, via the scheduled task),
 * Are.na (art, editorial, visual culture) or museums (objects, prints, craft: the Met, the
 * V&A and Cleveland together). The site runs all but Mobbin itself.
 */
export type ResearchSource = 'library' | 'mobbin' | 'arena' | 'museum';
export const RESEARCH_SOURCES: ResearchSource[] = ['library', 'mobbin', 'arena', 'museum'];
export const SOURCE_LABELS: Record<ResearchSource, string> = { library: 'Library', mobbin: 'Mobbin', arena: 'Are.na', museum: 'Museums' };
/** Anything unknown (and every search from before Are.na) is Mobbin's. */
export const sourceOf = (s: unknown): ResearchSource => (s === 'library' || s === 'arena' || s === 'museum' ? s : 'mobbin');
/** “Mobbin”, “Mobbin and Are.na”, “the library, Are.na and museums”. */
export function sourceList(sources: ResearchSource[]) {
  const names = RESEARCH_SOURCES.filter((s) => sources.includes(s)).map((s) => (s === 'museum' ? 'museums' : s === 'library' ? 'the library' : SOURCE_LABELS[s]));
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '';
}
export type MobbinPlatformHint = MobbinPlatform | 'any';
export type MobbinStatus = 'queued' | 'running' | 'done' | 'failed' | 'stopped';

export type MobbinStage = 'searching' | 'reviewing' | 'saving';

export type MobbinSearch = {
  key: string;
  source: ResearchSource;
  /** The follow-up this search was planned from; null for the original brief. */
  turnKey: string | null;
  query: string;
  platform: MobbinPlatform;
  /** Which part of the brief this search covers. */
  why: string | null;
  /** Go further: the one thing about the reference this search follows, and whether it looks for it in another field. */
  trait: string | null;
  leap: boolean;
  status: MobbinStatus;
  /** While running: what the Mac is doing right now. */
  stage: MobbinStage | null;
  /** Screens Mobbin returned, screens kept and saved, screens Claude set aside. */
  found: number | null;
  kept: number | null;
  skipped: number | null;
  /** Library: what it already covers for the brief, and what it lacks. */
  takeaway: string | null;
  error: string | null;
  requestedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
};

export type MobbinTurn = { key: string; text: string; at: string | null };
export type MobbinEvent = { key: string; at: string; text: string; searchKey: string | null };

export type MobbinResult = {
  key: string;
  searchKey: string | null;
  source: ResearchSource;
  /** Are.na: the site the block was saved from, when it's a link or a scraped image. */
  sourceUrl: string | null;
  /** Are.na: the channels it was found in. Museums: which one, and the image's terms. Library: its Type and collections. */
  context: string | null;
  /** Museums: who made it. */
  maker: string | null;
  mobbinId: string;
  appName: string;
  platform: MobbinPlatform;
  /** Its page at the source; null for something from the library. */
  mobbinUrl: string | null;
  /** Why this screen fits the brief, written by the Mac task after looking at it. */
  note: string | null;
  /** /media URL, resized. */
  thumb: string | null;
  /** /media URL, full size. */
  full: string | null;
  aspect: number | null;
  savedElementId: string | null;
};

/** A picture a brief started from: an item in the library, or an area of one. `itemId` is null once the item is deleted. */
export type BriefStart = { key: string; itemId: string | null; title: string; src: string; aspect: number; area: boolean };

export type MobbinBrief = {
  id: string;
  title: string;
  brief: string;
  /** The pictures it started from, shown above your words. */
  from: BriefStart[];
  platform: MobbinPlatformHint;
  summary: string | null;
  /** Which sources Claude may use for this brief. */
  sources: ResearchSource[];
  feedback: MobbinFeedback[];
  pinned: boolean;
  folderId: string | null;
  requestedAt: string | null;
  createdAt: string | null;
  turns: MobbinTurn[];
  events: MobbinEvent[];
  searches: MobbinSearch[];
  results: MobbinResult[];
};

export type FeedbackRating = 'good' | 'mixed' | 'poor';
/** What you thought of a turn's results; recent feedback guides future planning. */
export type MobbinFeedback = { key: string; turnKey: string | null; rating: FeedbackRating; text: string | null; at: string };

export type MobbinFolder = { id: string; name: string };

export type MobbinData = { briefs: MobbinBrief[]; folders: MobbinFolder[] };

export const isPending = (s: { status: MobbinStatus }) => s.status === 'queued' || s.status === 'running';

/** What a one-press “Go further” says in the thread when nothing was typed. */
export const GO_FURTHER = 'Go further: find the same moves in other fields.';

/** What pressing “Look in the library” says in the thread when nothing was typed. */
export const LOOK_IN_LIBRARY = 'Look in the library.';

/** How often the cloud scheduled task checks the Mobbin queue (hourly, on the hour). */
export const MAC_CHECK_MINUTES = 60;

const MUSEUM_HOSTS: [string, string][] = [
  ['metmuseum.org', 'The Met'],
  ['vam.ac.uk', 'V&A'],
  ['clevelandart.org', 'Cleveland Museum'],
];
/** Where a result's own link goes, for “Open on …”. */
export function openLabel(r: { source: ResearchSource; mobbinUrl: string | null }) {
  if (r.source !== 'museum') return SOURCE_LABELS[r.source];
  try {
    const host = new URL(r.mobbinUrl ?? '').hostname;
    return MUSEUM_HOSTS.find(([h]) => host === h || host.endsWith(`.${h}`))?.[1] ?? 'the museum';
  } catch {
    return 'the museum';
  }
}
