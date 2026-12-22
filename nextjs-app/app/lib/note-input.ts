import { normalizeHex } from './color';
import { MAX_NOTE_COLORS, MIN_CLIP, type NoteRegion } from './notes';

/** Reads what the browser sends for a note, or for a mark Research starts from without saving one. */

const MAX_SNAPSHOT_BYTES = 2_000_000;
export type Snapshot = { bytes: Buffer; ext: 'jpg' | 'png' };

export function readRegion(v: unknown): NoteRegion | null {
  if (!v || typeof v !== 'object') return null;
  const { x, y, w, h } = v as Record<string, unknown>;
  const nums = [x, y, w, h].map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;
  const [cx, cy] = nums.slice(0, 2).map((n) => Math.min(1, Math.max(0, n)));
  const cw = Math.min(1 - cx, Math.max(0, nums[2]));
  const ch = Math.min(1 - cy, Math.max(0, nums[3]));
  if (cw < 0.005 || ch < 0.005) return null;
  const r = (n: number) => Math.round(n * 10000) / 10000;
  return { x: r(cx), y: r(cy), w: r(cw), h: r(ch) };
}

/** A JPEG or PNG data URL → bytes, or null. */
export function readSnapshot(v: unknown): Snapshot | null {
  if (typeof v !== 'string') return null;
  const m = v.match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  const bytes = Buffer.from(m[2], 'base64');
  if (!bytes.length || bytes.length > MAX_SNAPSHOT_BYTES) return null;
  return { bytes, ext: m[1] === 'png' ? 'png' : 'jpg' };
}

/** The words, area, moment or clip, and colors, cleaned up. Any of them can be missing. */
export function readMark(body: Record<string, unknown>) {
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
  const region = readRegion(body.region);
  const time = Number.isFinite(Number(body.time)) && body.time !== null && body.time !== undefined ? Math.max(0, Math.round(Number(body.time) * 100) / 100) : null;
  const endRaw = body.end === null || body.end === undefined ? NaN : Number(body.end);
  const end = time !== null && Number.isFinite(endRaw) && endRaw - time >= MIN_CLIP ? Math.round(endRaw * 100) / 100 : null;
  const colors = [
    ...new Set((Array.isArray(body.colors) ? body.colors : []).map((c: unknown) => (typeof c === 'string' ? normalizeHex(c) : null)).filter(Boolean) as string[]),
  ].slice(0, MAX_NOTE_COLORS);
  return { text, region, time, end, colors };
}
