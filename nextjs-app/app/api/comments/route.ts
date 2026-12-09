import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/server';
import { normalizeHex } from '@/app/lib/color';
import { imageRefToUrl, MAX_NOTE_COLORS, type Note, type NoteRegion, MIN_CLIP } from '@/app/lib/notes';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

const ID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const KEY_RE = /^[A-Za-z0-9_-]+$/;
const MAX_SNAPSHOT_BYTES = 2_000_000;

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

function readRegion(v: unknown): NoteRegion | null {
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
function readSnapshot(v: unknown): { bytes: Buffer; ext: 'jpg' | 'png' } | null {
  if (typeof v !== 'string') return null;
  const m = v.match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  const bytes = Buffer.from(m[2], 'base64');
  if (!bytes.length || bytes.length > MAX_SNAPSHOT_BYTES) return null;
  return { bytes, ext: m[1] === 'png' ? 'png' : 'jpg' };
}

/**
 * POST { elementId, text?, region?, time?, end?, colors?, snapshot? } → adds a note. It needs
 * at least text, an area, a color or a clip (`time` to `end`). `snapshot` is a data URL of the cropped area.
 */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const elementId = String(body.elementId ?? '');
  if (!ID_RE.test(elementId)) return bad('Bad item');

  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
  const region = readRegion(body.region);
  const time = Number.isFinite(Number(body.time)) && body.time !== null && body.time !== undefined ? Math.max(0, Math.round(Number(body.time) * 100) / 100) : null;
  const endRaw = body.end === null || body.end === undefined ? NaN : Number(body.end);
  const end = time !== null && Number.isFinite(endRaw) && endRaw - time >= MIN_CLIP ? Math.round(endRaw * 100) / 100 : null;
  const colors = [
    ...new Set((Array.isArray(body.colors) ? body.colors : []).map((c: unknown) => (typeof c === 'string' ? normalizeHex(c) : null)).filter(Boolean) as string[]),
  ].slice(0, MAX_NOTE_COLORS);
  if (!text && !region && !colors.length && end === null) return bad('Write something, mark an area, pick a color or choose a clip');

  const exists = await writeClient.fetch<string | null>(`*[_type == "elements" && _id == $id][0]._id`, { id: elementId });
  if (!exists) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  let snapshotRef: string | null = null;
  const snap = region ? readSnapshot(body.snapshot) : null;
  if (snap) {
    try {
      const asset = await writeClient.assets.upload('image', snap.bytes, {
        filename: `note-${elementId}.${snap.ext}`,
        contentType: snap.ext === 'png' ? 'image/png' : 'image/jpeg',
      });
      snapshotRef = asset._id;
    } catch (e) {
      // The note still saves; it just shows the live crop instead of a stored one.
      console.error('note snapshot upload', e);
    }
  }

  const key = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const at = new Date().toISOString();
  const comment = {
    _type: 'comment',
    _key: key,
    ...(text ? { text } : {}),
    ...(region ? { region: { _type: 'object', ...region } } : {}),
    ...(time !== null ? { time } : {}),
    ...(end !== null ? { end } : {}),
    ...(colors.length ? { colors } : {}),
    ...(snapshotRef ? { snapshot: { _type: 'image', asset: { _type: 'reference', _ref: snapshotRef } } } : {}),
    dateAdded: at,
    parentElement: { _type: 'reference', _ref: elementId },
  };
  await writeClient.patch(elementId).setIfMissing({ comments: [] }).insert('after', 'comments[-1]', [comment]).commit();

  const note: Note = { key, text, at, region, time, end, colors, snapshot: imageRefToUrl(snapshotRef) };
  return NextResponse.json({ note });
}

/** DELETE { elementId, commentKey } */
export async function DELETE(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const { elementId, commentKey } = await req.json().catch(() => ({}));
  if (!ID_RE.test(String(elementId ?? '')) || !KEY_RE.test(String(commentKey ?? ''))) return bad('Missing elementId or commentKey');
  await writeClient.patch(String(elementId)).unset([`comments[_key=="${commentKey}"]`]).commit();
  return NextResponse.json({ ok: true });
}
