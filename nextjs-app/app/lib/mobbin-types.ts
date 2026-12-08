export type MobbinPlatform = 'ios' | 'web';
/** Where a search runs: Mobbin (product screens, via the scheduled task) or Are.na (art, editorial, visual culture; run by the site). */
export type ResearchSource = 'mobbin' | 'arena';
export const RESEARCH_SOURCES: ResearchSource[] = ['mobbin', 'arena'];
export const SOURCE_LABELS: Record<ResearchSource, string> = { mobbin: 'Mobbin', arena: 'Are.na' };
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
  status: MobbinStatus;
  /** While running: what the Mac is doing right now. */
  stage: MobbinStage | null;
  /** Screens Mobbin returned, screens kept and saved, screens Claude set aside. */
  found: number | null;
  kept: number | null;
  skipped: number | null;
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
  /** Are.na: the channels it was found in. */
  context: string | null;
  mobbinId: string;
  appName: string;
  platform: MobbinPlatform;
  mobbinUrl: string;
  /** Why this screen fits the brief, written by the Mac task after looking at it. */
  note: string | null;
  /** /media URL, resized. */
  thumb: string | null;
  /** /media URL, full size. */
  full: string | null;
  aspect: number | null;
  savedElementId: string | null;
};

export type MobbinBrief = {
  id: string;
  title: string;
  brief: string;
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

/** How often the cloud scheduled task checks the Mobbin queue (hourly, on the hour). */
export const MAC_CHECK_MINUTES = 60;
