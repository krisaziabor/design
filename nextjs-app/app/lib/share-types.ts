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
  /** Results held back because they're in GS, or their library item is gone. For the owner, never the visitor. */
  leftOut: number;
};
