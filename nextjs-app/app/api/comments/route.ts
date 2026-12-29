import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getSession } from '@/app/lib/auth/server';
import { readMark, readSnapshot } from '@/app/lib/note-input';
import { imageRefToUrl, type Note } from '@/app/lib/notes';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

const ID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const KEY_RE = /^[A-Za-z0-9_-]+$/;

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

/**
 * POST { elementId, text?, region?, time?, end?, colors?, snapshot? } → adds a note. It needs
 * at least text, an area, a color or a clip (`time` to `end`). `snapshot` is a data URL of the cropped area.
 */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const elementId = String(body.elementId ?? '');
  if (!ID_RE.test(elementId)) return bad('Bad item');

  const { text, region, time, end, colors } = readMark(body);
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
  // Shared collections show notes, so what's added or deleted reaches them at once.
  revalidateTag('library');

  const note: Note = { key, text, at, region, time, end, colors, snapshot: imageRefToUrl(snapshotRef) };
  return NextResponse.json({ note });
}

/** DELETE { elementId, commentKey } */
export async function DELETE(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const { elementId, commentKey } = await req.json().catch(() => ({}));
  if (!ID_RE.test(String(elementId ?? '')) || !KEY_RE.test(String(commentKey ?? ''))) return bad('Missing elementId or commentKey');
  await writeClient.patch(String(elementId)).unset([`comments[_key=="${commentKey}"]`]).commit();
  revalidateTag('library');
  return NextResponse.json({ ok: true });
}
