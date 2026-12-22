import 'server-only';
import { dataset, projectId } from '@/sanity/lib/api';
import { writeClient } from '@/sanity/lib/write-client';
import type { ClaudeImage } from './mobbin-plan';
import { readMark, readSnapshot, type Snapshot } from './note-input';
import { markBrief, noteBrief, type NoteRegion } from './notes';

const ID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const KEY_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** A Sanity image ref as a JPEG (at most 1200px wide, and short enough for Claude to accept), base64, for Claude to look at. */
async function imageForClaude(ref: string | null | undefined): Promise<ClaudeImage | null> {
  const m = ref?.match(/^image-([A-Za-z0-9]+)-(\d+x\d+)-([a-z0-9]+)$/);
  if (!m) return null;
  const res = await fetch(`https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}.${m[3]}?w=1200&h=4000&fit=max&fm=jpg&q=85`);
  if (!res.ok) return null;
  return { data: Buffer.from(await res.arrayBuffer()).toString('base64'), mediaType: 'image/jpeg' };
}

/** The note a brief starts from: the brief text it becomes, and the picture(s) to show Claude. */
export async function loadNote(input: { itemId?: unknown; key?: unknown }) {
  const itemId = String(input.itemId ?? '');
  const key = String(input.key ?? '');
  if (!ID_RE.test(itemId) || !KEY_RE.test(key)) return null;
  const doc = await writeClient.fetch<{
    title: string;
    type: string | null;
    image: string | null;
    isVideo: boolean;
    note: { text: string | null; region: NoteRegion | null; time: number | null; end: number | null; colors: string[] | null; snapshot: string | null } | null;
  } | null>(
    `*[_type == "elements" && _id == $itemId][0]{
      "title": coalesce(fileName, url, "Untitled"), "type": libraryType->name,
      "image": coalesce(image.asset._ref, thumbnail.asset._ref),
      "isVideo": lower(fileType) in ["mp4", "mov", "webm", "youtube"],
      "note": comments[_key == $key][0]{ text, region{ x, y, w, h }, time, end, colors, "snapshot": snapshot.asset._ref }
    }`,
    { itemId, key },
  );
  if (!doc?.note) return null;
  const n = doc.note;
  const title = doc.title.replace(/\.[a-z0-9]{2,5}$/i, '');
  const brief = noteBrief(
    { key, text: n.text ?? '', at: null, region: n.region, time: n.time, end: n.end ?? null, colors: n.colors ?? [], snapshot: n.snapshot },
    { id: itemId, title, type: doc.type, isVideo: doc.isVideo },
  ).slice(0, 4000);
  // The marked area if there is one; otherwise the whole item, so Claude sees what the words are about.
  const images = [await imageForClaude(n.snapshot ?? doc.image).catch(() => null)].filter((i): i is ClaudeImage => Boolean(i));
  return { itemId, key, brief, images };
}

/**
 * An item a brief starts from without a saved note: all of it, or what was marked on it
 * (`mark`: words, an area with its `snapshot`, colors, a clip).
 */
export async function loadItem(input: { itemId?: unknown; mark?: unknown }) {
  const itemId = String(input.itemId ?? '');
  if (!ID_RE.test(itemId)) return null;
  const doc = await writeClient.fetch<{ title: string; type: string | null; image: string | null; isVideo: boolean } | null>(
    `*[_type == "elements" && _id == $itemId][0]{
      "title": coalesce(fileName, url, "Untitled"), "type": libraryType->name,
      "image": coalesce(image.asset._ref, thumbnail.asset._ref),
      "isVideo": lower(fileType) in ["mp4", "mov", "webm", "youtube"]
    }`,
    { itemId },
  );
  if (!doc) return null;
  const raw = (input.mark && typeof input.mark === 'object' ? input.mark : {}) as Record<string, unknown>;
  const mark = readMark(raw);
  const snapshot = mark.region ? readSnapshot(raw.snapshot) : null;
  const image: ClaudeImage | null = snapshot
    ? { data: snapshot.bytes.toString('base64'), mediaType: snapshot.ext === 'png' ? 'image/png' : 'image/jpeg' }
    : await imageForClaude(doc.image).catch(() => null);
  const brief = markBrief(
    mark,
    { id: itemId, title: doc.title.replace(/\.[a-z0-9]{2,5}$/i, ''), type: doc.type, isVideo: doc.isVideo },
    snapshot ? 'area' : image ? 'item' : null,
  ).slice(0, 4000);
  return { itemId, brief, images: image ? [image] : [], snapshot };
}

/** What a brief starts from: a saved note (`key`), or an item and maybe something marked on it. */
export async function loadStart(input: {
  itemId?: unknown;
  key?: unknown;
  mark?: unknown;
}): Promise<{ itemId: string; key: string | null; brief: string; images: ClaudeImage[]; snapshot: Snapshot | null } | null> {
  if (input.key) {
    const note = await loadNote(input);
    return note && { ...note, snapshot: null };
  }
  const item = await loadItem(input);
  return item && { ...item, key: null };
}

/** One place a brief started from, as stored on it. */
export type StoredStart = { itemId?: string; noteKey?: string | null; snapshot?: { asset?: { _ref?: string } } | null };

/** The pictures behind a brief that started from the library, for looking at the reference again later. */
export async function notePictures(starts: StoredStart[] | null | undefined): Promise<ClaudeImage[]> {
  const loaded = await Promise.all(
    (starts ?? []).map(async (n): Promise<ClaudeImage[]> => {
      if (n.snapshot?.asset?._ref) {
        const area = await imageForClaude(n.snapshot.asset._ref);
        return area ? [area] : [];
      }
      return (await loadStart({ itemId: n.itemId, key: n.noteKey }))?.images ?? [];
    }).map((p) => p.catch(() => [])),
  );
  return loaded.flat();
}
