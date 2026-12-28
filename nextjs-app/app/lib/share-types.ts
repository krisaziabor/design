import type { MobbinPlatform, ResearchSource } from './mobbin-types';

export type ShareStatus = 'waiting' | 'open' | 'expired' | 'ended' | 'revoked';

/** An asset file name, as in /media/images/<file>. */
export type SharedImage = { file: string; aspect: number };

export type SharedResult = {
  key: string;
  title: string;
  maker: string | null;
  /** Why it fits. */
  note: string | null;
  image: SharedImage;
  /** The site it came from first. */
  original: string | null;
  /** Its page where it was found; null for something from the library. */
  page: { href: string; label: string } | null;
};
export type SharedSearch = { key: string; query: string; where: string; platform: MobbinPlatform; small: boolean; results: SharedResult[] };
export type SharedSection = { key: string; trait: string | null; searches: SharedSearch[] };
export type SharedResearch = {
  title: string;
  summary: string | null;
  brief: { text: string | null; from: { key: string; title: string; image: SharedImage }[] } | null;
  sections: SharedSection[];
  sources: ResearchSource[];
  count: number;
};

export type AccessStatus = 'pending' | 'approved' | 'declined';

/** Someone with a link asking to see it for longer, or again. */
export type AccessRequest = {
  id: string;
  name: string;
  note: string | null;
  askedAt: string;
  status: AccessStatus;
  /** Approved: whether they've come back yet, and until when it's theirs. */
  openedAt: string | null;
  viewUntil: string | null;
};
/** One waiting in Review. */
export type PendingAccess = Pick<AccessRequest, 'id' | 'name' | 'note' | 'askedAt'> & {
  title: string;
  href: string;
  /** Asked from the browser that opened the link, rather than another one. */
  sameBrowser: boolean;
};
export type AccessCount = { count: number; latest: string | null };
