import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { uuid } from '@sanity/uuid';
import { del, get } from '@vercel/blob';
import { getSession } from '@/app/lib/auth/server';
import { fetchMedia, imageFallback, MAX_REMOTE_VIDEO } from '@/app/lib/ingest/metadata';
import { refArray } from '@/app/lib/ingest/refs';
import { sanitizeCreator } from '@/app/lib/creator';
import { getTaxonomy } from '@/app/lib/ingest/taxonomy';
import { RESOURCE_GROUPS } from '@/app/lib/library-types';
import { TEXT_ONLY_GROUP } from '@/app/lib/ingest/visuals';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';
export const maxDuration = 120;

const MAX_UPLOAD_BYTES = 250 * 1024 * 1024;
const MAX_REMOTE_IMAGE = 25 * 1024 * 1024;

const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'application/pdf': 'pdf',
};
const IMAGE_ASSET_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/svg+xml']);

type Payload = {
  title?: string;
  url?: string | null;
  description?: string | null;
  claudeNote?: string | null;
  source?: string | null;
  typeId?: string | null;
  collectionIds?: string[];
  section?: string;
  resourceGroup?: string | null;
  remoteImageUrl?: string | null;
  remoteVideoUrl?: string | null;
  /** The remote video is a smaller copy than the source has: its short side in pixels. */
  reducedTo?: number | null;
  blobUrl?: string | null;
  fileName?: string | null;
  /** The file is a screenshot of `url`, added by hand because the page couldn't be read. */
  screenshot?: boolean;
  creator?: unknown;
};

type Media = { buffer: Buffer; contentType: string; filename: string };

async function readBlob(url: string): Promise<Media | null> {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !u.hostname.endsWith('.blob.vercel-storage.com')) return null;
  const got = await get(url, { access: 'private' });
  if (!got || !got.stream) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = got.stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_UPLOAD_BYTES) throw new Error('File is too large');
    chunks.push(value);
  }
  return {
    buffer: Buffer.concat(chunks),
    contentType: got.blob.contentType ?? 'application/octet-stream',
    filename: decodeURIComponent(u.pathname.split('/').pop() || 'upload'),
  };
}

async function fileToMedia(f: File | null): Promise<Media | null> {
  if (!f || typeof f === 'string' || f.size === 0) return null;
  return { buffer: Buffer.from(await f.arrayBuffer()), contentType: f.type || 'application/octet-stream', filename: f.name };
}

async function uploadAsset(kind: 'image' | 'file', m: Media) {
  const asset = await writeClient.assets.upload(kind, m.buffer, { filename: m.filename, contentType: m.contentType });
  return { _type: kind, asset: { _type: 'reference', _ref: asset._id } };
}

/**
 * Save a new item. multipart/form-data:
 *  payload: JSON (title, url, filing, remote media URLs, blobUrl for large uploads)
 *  file:    the uploaded file (small files; large ones come through Vercel Blob)
 *  poster:  a JPEG frame for videos/PDFs, used as the grid thumbnail
 */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Upload was too large or malformed' }, { status: 400 });
  }
  let p: Payload;
  try {
    p = JSON.parse(String(form.get('payload') ?? '{}'));
  } catch {
    return NextResponse.json({ error: 'Bad payload' }, { status: 400 });
  }

  // Filing: only accept ids that exist.
  const { types, collections } = await getTaxonomy();
  let section = p.section === 'resources' ? 'resources' : 'library';
  let typeId = section === 'library' ? types.find((t) => t.id === p.typeId)?.id ?? null : null;
  let resourceGroup =
    section === 'resources' && RESOURCE_GROUPS.includes(p.resourceGroup as (typeof RESOURCE_GROUPS)[number])
      ? p.resourceGroup
      : null;
  const collectionIds = [...new Set(p.collectionIds ?? [])].filter((id) => collections.some((c) => c.id === id)).slice(0, 12);

  const url = typeof p.url === 'string' && /^https?:\/\//i.test(p.url) ? p.url.slice(0, 2048) : null;
  const title = (p.title ?? '').toString().trim().slice(0, 200);
  const description = (p.description ?? '').toString().trim().slice(0, 1000) || undefined;
  const claudeNote = (p.claudeNote ?? '').toString().trim().slice(0, 2000) || undefined;
  const creator = sanitizeCreator(p.creator);

  try {
    // The primary media: an upload (direct or via Blob), a remote video, or a remote image.
    let primary = await fileToMedia(form.get('file') as File | null);
    let blobToDelete: string | null = null;
    if (!primary && p.blobUrl) {
      primary = await readBlob(p.blobUrl);
      if (!primary) return NextResponse.json({ error: 'Upload not found' }, { status: 400 });
      blobToDelete = p.blobUrl;
    }
    let videoMissed = false;
    let reducedTo: number | null = null;
    if (!primary && p.remoteVideoUrl) {
      const v = await fetchMedia(p.remoteVideoUrl, 'video', MAX_REMOTE_VIDEO);
      if (v) {
        primary = { ...v, filename: `${title || 'video'}.${EXT_BY_TYPE[v.contentType] ?? 'mp4'}` };
        if (Number.isInteger(p.reducedTo) && p.reducedTo! > 0 && p.reducedTo! < 10_000) reducedTo = p.reducedTo!;
      } else videoMissed = true;
    }
    const poster = await fileToMedia(form.get('poster') as File | null);

    let image: Media | null = null;
    let fileAsset: Media | null = null;
    let thumb: Media | null = poster;

    if (primary) {
      if (!EXT_BY_TYPE[primary.contentType]) {
        return NextResponse.json({ error: `Unsupported file type (${primary.contentType})` }, { status: 415 });
      }
      if (IMAGE_ASSET_TYPES.has(primary.contentType)) image = primary;
      else fileAsset = primary;
    }
    if (!image && !thumb && p.remoteImageUrl) {
      const fallback = imageFallback(p.remoteImageUrl);
      const r =
        (await fetchMedia(p.remoteImageUrl, 'image', MAX_REMOTE_IMAGE)) ??
        (fallback ? await fetchMedia(fallback, 'image', MAX_REMOTE_IMAGE) : null);
      if (r && IMAGE_ASSET_TYPES.has(r.contentType)) {
        const m = { ...r, filename: `${title || 'image'}.${EXT_BY_TYPE[r.contentType]}` };
        if (fileAsset) thumb = m;
        else image = m;
      }
    }

    // A post on X with nothing to look at is read, not looked at: it files under References.
    if (p.source === 'x' && !image && !fileAsset && !thumb) {
      section = 'resources';
      typeId = null;
      resourceGroup = TEXT_ONLY_GROUP;
    }

    // A screenshot added by hand to a link that couldn't be read: the item is still the link.
    const linkShot = Boolean(url && p.screenshot && image && image === primary);
    const fileType = primary && !linkShot
      ? EXT_BY_TYPE[primary.contentType]
      : p.source === 'youtube'
        ? 'youtube'
        : 'url';

    const [imageField, fileField, thumbField] = await Promise.all([
      image ? uploadAsset('image', image) : null,
      fileAsset ? uploadAsset('file', fileAsset) : null,
      thumb ? uploadAsset('image', thumb) : null,
    ]);

    const id = uuid();
    const now = new Date().toISOString();
    const fileName = title || p.fileName || (url ? new URL(url).hostname.replace(/^www\./, '') : 'Untitled');
    await writeClient.create({
      _id: id,
      _type: 'elements',
      fileName,
      fileType,
      eagleId: `web-${id}`,
      ...(url ? { url } : {}),
      ...(description ? { caption: description } : {}),
      ...(claudeNote ? { claudeNote } : {}),
      ...(creator ? { creator: { _type: 'creator', ...creator } } : {}),
      ...(imageField ? { image: imageField } : {}),
      ...(fileField ? { file: fileField } : {}),
      ...(reducedTo ? { reducedTo } : {}),
      ...(thumbField ? { thumbnail: thumbField } : {}),
      fileUploaded: true,
      section,
      ...(typeId ? { libraryType: { _type: 'reference', _ref: typeId } } : {}),
      ...(resourceGroup ? { resourceGroup } : {}),
      collections: refArray(collectionIds),
      dateAdded: now,
      dateUpdated: now,
    });

    if (blobToDelete) await del(blobToDelete).catch(() => {});
    revalidateTag('library');
    return NextResponse.json({ id, videoMissed });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not save' }, { status: 500 });
  }
}
