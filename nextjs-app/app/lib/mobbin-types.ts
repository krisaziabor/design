export type MobbinPlatform = 'ios' | 'web';
export type MobbinStatus = 'queued' | 'running' | 'done' | 'failed';

export type MobbinResult = {
  key: string;
  mobbinId: string;
  appName: string;
  platform: MobbinPlatform;
  mobbinUrl: string;
  /** /media URL, resized. */
  thumb: string | null;
  /** /media URL, full size. */
  full: string | null;
  aspect: number | null;
  savedElementId: string | null;
};

export type MobbinQuery = {
  id: string;
  query: string;
  platform: MobbinPlatform;
  status: MobbinStatus;
  error: string | null;
  pinned: boolean;
  folderId: string | null;
  requestedAt: string | null;
  completedAt: string | null;
  results: MobbinResult[];
};

export type MobbinFolder = { id: string; name: string };

export type MobbinData = { queries: MobbinQuery[]; folders: MobbinFolder[] };
