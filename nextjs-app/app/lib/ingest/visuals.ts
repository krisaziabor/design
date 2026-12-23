/** One picture or video in a post. A post with four images has four; each is saved as its own item. */
export type IngestVisual = {
  imageUrl: string | null;
  videoUrl: string | null;
  /** The video is a smaller copy, because the sharpest is too big to save: its short side in pixels (720 for 720p). */
  reducedTo?: number | null;
};

/** Text-only posts file under Resources › References: they're read, not looked at. */
export const TEXT_ONLY_GROUP = 'References';

/** A post on X with no image or video (and whose media could be seen). */
export function isTextOnlyPost(m: { source: string | null | undefined; media?: IngestVisual[] | null; unread?: boolean }) {
  return m.source === 'x' && !m.unread && Array.isArray(m.media) && m.media.length === 0;
}
