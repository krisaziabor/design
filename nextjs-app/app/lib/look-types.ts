/** One item waiting for its picture to be put into words. */
export type PendingLook = {
  id: string;
  title: string;
  /** Its file (a /media URL) when a still picture of it isn't enough, or there isn't one: a video, GIF or SVG. */
  file: string | null;
  isVideo: boolean;
  /** Has a still picture in the library already. */
  hasPicture: boolean;
  /** Added in the last two weeks: described without being asked. */
  recent: boolean;
};

/** Sent back by the browser: which item, and frames or a drawing of its file when it could make them. */
export type LookAsk = {
  id: string;
  /** JPEG data URLs, in order. */
  frames?: string[];
  /** A larger first look at a video that has no cover, to become one. */
  cover?: string;
};

export const LOOKS_AT_ONCE = 6;
export const MAX_FRAMES = 4;
/** Roughly what describing one costs, in dollars: a small picture in, a couple of sentences out. */
export const LOOK_COST = 0.006;
