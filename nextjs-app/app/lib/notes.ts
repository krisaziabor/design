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
  /** Seconds into a video the note was left at. */
  time: number | null;
  colors: string[];
  /** /media URL of the cropped area, saved with the note. */
  snapshot: string | null;
};

export const MAX_NOTE_COLORS = 8;

/** image-<hash>-<w>x<h>-<ext> → /media/images/<hash>-<w>x<h>.<ext> */
export function imageRefToUrl(ref?: string | null): string | null {
  const m = ref?.match(/^image-([A-Za-z0-9]+)-(\d+x\d+)-([a-z0-9]+)$/);
  return m ? `/media/images/${m[1]}-${m[2]}.${m[3]}` : null;
}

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
  if (note.region) {
    lines.push(
      `**Area:** ${describeRegion(note.region)} of the ${item.isVideo ? 'frame' : 'image'}${note.time != null ? `, at ${clock(note.time)}` : ''}`,
    );
  } else if (note.time != null) {
    lines.push(`**At:** ${clock(note.time)}`);
  }
  if (note.colors.length) lines.push(`**Colors:** ${note.colors.join(', ')}`);
  if (note.snapshot) lines.push(`**Snapshot:** ${origin}${note.snapshot}`);
  lines.push(`**Item:** ${origin}/elements/${item.id}`);
  if (item.source) lines.push(`**Source:** ${item.source}`);
  return lines.join('\n');
}

/** What Research is asked when a brief starts from a note. */
export function noteBrief(note: Note, item: NoteItemContext) {
  const parts = [`From a note on “${item.title}”${item.type ? ` (${item.type})` : ''} in my library.`];
  if (note.text.trim()) parts.push(note.text.trim());
  if (note.region) parts.push(`The note marks ${describeRegion(note.region)} of the ${item.isVideo ? 'video frame' : 'image'} (attached).`);
  else parts.push(`The ${item.isVideo ? 'video’s cover' : 'item’s image'} is attached.`);
  if (note.colors.length) parts.push(`Colors I picked out: ${note.colors.join(', ')}.`);
  parts.push('Find references that share what this note is pointing at.');
  return parts.join('\n\n');
}
