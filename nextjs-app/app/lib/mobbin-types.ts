export type MobbinPlatform = 'ios' | 'web';
export type MobbinPlatformHint = MobbinPlatform | 'any';
export type MobbinStatus = 'queued' | 'running' | 'done' | 'failed' | 'stopped';

export type MobbinStage = 'searching' | 'reviewing' | 'saving';

export type MobbinSearch = {
  key: string;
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
  pinned: boolean;
  folderId: string | null;
  requestedAt: string | null;
  createdAt: string | null;
  turns: MobbinTurn[];
  events: MobbinEvent[];
  searches: MobbinSearch[];
  results: MobbinResult[];
};

export type MobbinFolder = { id: string; name: string };

export type MobbinData = { briefs: MobbinBrief[]; folders: MobbinFolder[] };

export const isPending = (s: { status: MobbinStatus }) => s.status === 'queued' || s.status === 'running';

/** How often the scheduled task on the Mac checks the queue (its cron is every 30 minutes). */
export const MAC_CHECK_MINUTES = 30;
