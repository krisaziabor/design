import 'server-only';
import { dataset, projectId } from '@/sanity/lib/api';
import { writeClient } from '@/sanity/lib/write-client';
import type { ClaudeImage } from './mobbin-plan';
import { noteBrief, type NoteRegion } from './notes';

const ID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const KEY_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** A Sanity image ref as a JPEG (at most 1200px wide), base64, for Claude to look at. */
async function imageForClaude(ref: string | null | undefined): Promise<ClaudeImage | null> {
  const m = ref?.match(/^image-([A-Za-z0-9]+)-(\d+x\d+)-([a-z0-9]+)$/);
  if (!m) return null;
  const res = await fetch(`https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}.${m[3]}?w=1200&fit=max&fm=jpg&q=85`);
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

/** The pictures behind a brief that started from notes, for looking at the reference again later. */
export async function notePictures(notes: { itemId?: string; noteKey?: string }[] | null | undefined): Promise<ClaudeImage[]> {
  const loaded = await Promise.all((notes ?? []).map((n) => loadNote({ itemId: n.itemId, key: n.noteKey }).catch(() => null)));
  return loaded.flatMap((n) => n?.images ?? []);
}
