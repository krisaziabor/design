/**
 * Notes on an item (stored as `comments` on the element). A note can be text, an area of
 * the image (or of a paused video frame, with its time), colors picked from it, or any mix.
 */

/** A box on the media, as fractions of its width and height (0–1). */
export type NoteRegion = { x: number; y: number; w: number; h: number };

export type Note = {
  key: string;
  text: string;
  at: string | null;
  region: NoteRegion | null;
  /** Seconds into a video the note was left at; the start, when the note is about a clip. */
  time: number | null;
  /** Where the clip ends, in seconds, when the note is about a stretch of the video. */
  end: number | null;
  colors: string[];
  /** /media URL of the cropped area, saved with the note. */
  snapshot: string | null;
};

export const MAX_NOTE_COLORS = 8;
/** The shortest clip a note can be about, in seconds. */
export const MIN_CLIP = 0.3;

/** "0:03–0:07" for a clip, "0:03" for a moment, null for neither. */
export function noteWhen(n: Pick<Note, 'time' | 'end'>) {
  if (n.time == null) return null;
  if (n.end == null) return clock(n.time);
  // A clip inside one second reads as "0:03.2–0:03.8" rather than "0:03–0:03".
  if (Math.floor(n.time) === Math.floor(n.end)) return `${clock(n.time)}.${Math.floor((n.time % 1) * 10)}–${clock(n.end)}.${Math.floor((n.end % 1) * 10)}`;
  return `${clock(n.time)}–${clock(n.end)}`;
}

/** image-<hash>-<w>x<h>-<ext> → /media/images/<hash>-<w>x<h>.<ext> */
export function imageRefToUrl(ref?: string | null): string | null {
  const m = ref?.match(/^image-([A-Za-z0-9]+)-(\d+x\d+)-([a-z0-9]+)$/);
  return m ? `/media/images/${m[1]}-${m[2]}.${m[3]}` : null;
}

/** What makes a comment a note, and what's read of it. For a query on an element. */
export const NOTES_FIELD = `coalesce(comments[defined(text) || defined(region) || count(colors) > 0 || defined(end)]{
      "key": _key, "text": coalesce(text, ""), "at": dateAdded, "region": region{ x, y, w, h }, "time": time, "end": end,
      "colors": coalesce(colors, []), "snapshot": snapshot.asset._ref
    }, [])`;
export type RawNote = Omit<Note, 'snapshot'> & { snapshot: string | null };

/** Notes as read with NOTES_FIELD, newest first. */
export const toNotes = (raw: RawNote[]): Note[] =>
  raw
    .map((n) => ({ ...n, region: n.region ?? null, time: n.time ?? null, end: n.end ?? null, snapshot: imageRefToUrl(n.snapshot) }))
    .sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));

export function clock(secs: number) {
  if (!Number.isFinite(secs) || secs < 0) secs = 0;
  const s = Math.floor(secs % 60).toString().padStart(2, '0');
  const m = Math.floor((secs / 60) % 60);
  const h = Math.floor(secs / 3600);
  return h ? `${h}:${m.toString().padStart(2, '0')}:${s}` : `${m}:${s}`;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Where the area sits, in words a model can use: "the top-left, 10–40% across, 5–30% down". */
export function describeRegion(r: NoteRegion) {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const v = cy < 0.34 ? 'top' : cy > 0.66 ? 'bottom' : 'middle';
  const h = cx < 0.34 ? 'left' : cx > 0.66 ? 'right' : 'center';
  const where = v === 'middle' && h === 'center' ? 'the center' : `the ${v === 'middle' ? '' : v}${v !== 'middle' && h !== 'center' ? '-' : ''}${h === 'center' ? '' : h}`;
  return `${where}, ${pct(r.x)}–${pct(r.x + r.w)} across and ${pct(r.y)}–${pct(r.y + r.h)} down`;
}

export type NoteItemContext = {
  id: string;
  title: string;
  type?: string | null;
  collections?: string[];
  source?: string | null;
  isVideo?: boolean;
};

/** A note as Markdown, ready to paste into a prompt. */
export function noteMarkdown(note: Note, item: NoteItemContext, origin: string) {
  const where = [item.type, item.collections?.length ? `in ${item.collections.join(', ')}` : null].filter(Boolean).join(', ');
  const lines = [`### Note on “${item.title}”${where ? ` (${where})` : ''}`, ''];
  if (note.text.trim()) lines.push(note.text.trim(), '');
  if (note.end != null && note.time != null) lines.push(`**Clip:** ${clock(note.time)} to ${clock(note.end)} of the video`);
  if (note.region) {
    lines.push(
      `**Area:** ${describeRegion(note.region)} of the ${item.isVideo ? 'frame' : 'image'}${note.time != null && note.end == null ? `, at ${clock(note.time)}` : ''}`,
    );
  } else if (note.time != null && note.end == null) {
    lines.push(`**At:** ${clock(note.time)}`);
  }
  if (note.colors.length) lines.push(`**Colors:** ${note.colors.join(', ')}`);
  if (note.snapshot) lines.push(`**Snapshot:** ${origin}${note.snapshot}`);
  lines.push(`**Item:** ${origin}/elements/${item.id}`);
  if (item.source) lines.push(`**Source:** ${item.source}`);
  return lines.join('\n');
}

/**
 * What Research is asked when a brief starts from an item, or from something marked on it
 * without saving a note. `picture` is what goes with it: the marked area, the whole item, or nothing.
 */
export function markBrief(mark: Pick<Note, 'text' | 'region' | 'time' | 'end' | 'colors'>, item: NoteItemContext, picture: 'area' | 'item' | null) {
  const parts = [`Starting from “${item.title}”${item.type ? ` (${item.type})` : ''} in my library.`];
  if (mark.text.trim()) parts.push(mark.text.trim());
  if (mark.end != null && mark.time != null) parts.push(`It’s about the stretch of the video from ${clock(mark.time)} to ${clock(mark.end)}.`);
  if (mark.region) parts.push(`I marked ${describeRegion(mark.region)} of the ${item.isVideo ? 'video frame' : 'image'}${picture === 'area' ? ' (attached)' : ''}.`);
  if (picture === 'item') parts.push(`The ${item.isVideo ? 'video’s cover' : 'whole image'} is attached.`);
  if (mark.colors.length) parts.push(`Colors I picked out: ${mark.colors.join(', ')}.`);
  parts.push(`Find references that share what makes ${mark.region ? 'this area' : 'it'} distinctive.`);
  return parts.join('\n\n');
}

/** What Research is asked when a brief starts from a note. */
export function noteBrief(note: Note, item: NoteItemContext) {
  const parts = [`From a note on “${item.title}”${item.type ? ` (${item.type})` : ''} in my library.`];
  if (note.text.trim()) parts.push(note.text.trim());
  if (note.end != null && note.time != null) parts.push(`It’s about the stretch of the video from ${clock(note.time)} to ${clock(note.end)}.`);
  if (note.region) parts.push(`The note marks ${describeRegion(note.region)} of the ${item.isVideo ? 'video frame' : 'image'} (attached).`);
  else parts.push(`The ${item.isVideo ? 'video’s cover' : 'item’s image'} is attached.`);
  if (note.colors.length) parts.push(`Colors I picked out: ${note.colors.join(', ')}.`);
  parts.push('Find references that share what this note is pointing at.');
  return parts.join('\n\n');
}
