import 'server-only';
import { revalidateTag } from 'next/cache';
import { sanitizeCreator, type Creator } from '@/app/lib/creator';
import { RESOURCE_GROUPS } from '@/app/lib/library-types';
import { imageRefToUrl } from '@/app/lib/notes';
import { newElement } from '@/app/lib/ingest/element';
import { EXT_BY_TYPE, IMAGE_ASSET_TYPES, MAX_REMOTE_IMAGE, uploadAsset, type AssetField } from '@/app/lib/ingest/media';
import { classify, fetchMedia, fetchMetadata, hostOf, imageFallback, MAX_REMOTE_VIDEO, twimgOriginal, type IngestMetadata } from '@/app/lib/ingest/metadata';
import { isSuggestConfigured, suggestFiling } from '@/app/lib/ingest/suggest';
import { getTaxonomy } from '@/app/lib/ingest/taxonomy';
import { writeClient } from '@/sanity/lib/write-client';
import type { Capture, CaptureCount, CaptureKind } from './capture-types';

/**
 * The review queue: what the Chrome extension saved, kept apart from the library as
 * `capture` documents until it's added. Adding turns one into an `elements` document and
 * removes it from the queue, in one transaction.
 *
 * Ids start with "capture." on purpose: Sanity never shows a document whose id has a dot
 * in it to anyone without a token.
 */

export const CAPTURE_ID_RE = /^capture\.[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

/** Filing that hasn't finished by now was cut off (the server stopped); Review asks for it again. */
export const FILING_TIMEOUT_MS = 150_000;
/** How long something you removed can still be brought back, before it's deleted for good. */
const KEEP_REMOVED_MS = 24 * 60 * 60 * 1000;

const WAITING = `_type == "capture" && !defined(removedAt)`;

export type CaptureDoc = {
  _id: string;
  _type: 'capture';
  kind: CaptureKind;
  url: string;
  title: string;
  description?: string;
  siteName?: string;
  creator?: Creator;
  /** What it looked like: the screenshot, the picture, or a frame of the video. */
  image?: AssetField;
  file?: AssetField;
  /** Where the original picture or video lives. */
  mediaUrl?: string;
  /** A video's cover image, to find it again in a post with several. */
  posterUrl?: string;
  /** The link leads somewhere other than the page it was picked on (a thumbnail in a feed). */
  linked?: boolean;
  /** `image` is already the picture itself, not a screenshot of it. */
  original?: boolean;
  missed?: boolean;
  reducedTo?: number;
  status: 'filing' | 'ready';
  section?: 'library' | 'resources';
  typeId?: string;
  resourceGroup?: string;
  collectionIds?: string[];
  reason?: string;
  note?: string;
  /** You changed the title or filing, so Claude's suggestion no longer replaces them. */
  touched?: boolean;
  capturedAt: string;
  filingSince?: string;
  removedAt?: string;
};

const refOf = (f?: AssetField | null) => f?.asset._ref ?? null;

function fileRefToUrl(ref: string | null) {
  const m = ref?.match(/^file-([A-Za-z0-9]+)-([a-z0-9]+)$/);
  return m ? `/media/files/${m[1]}.${m[2]}` : null;
}

function toCapture(d: CaptureDoc & { saved: boolean }): Capture {
  const size = refOf(d.image)?.match(/-(\d+)x(\d+)-[a-z0-9]+$/);
  return {
    id: d._id,
    kind: d.kind,
    url: d.url,
    host: hostOf(d.url),
    title: d.title,
    description: d.description ?? null,
    creator: d.creator ? { name: d.creator.name ?? null, handle: d.creator.handle ?? null, url: d.creator.url ?? null } : null,
    image: imageRefToUrl(refOf(d.image)),
    width: size ? Number(size[1]) : null,
    height: size ? Number(size[2]) : null,
    video: fileRefToUrl(refOf(d.file)),
    missed: d.missed === true,
    working: d.status === 'filing',
    capturedAt: d.capturedAt,
    filing: {
      section: d.section === 'resources' ? 'resources' : 'library',
      typeId: d.typeId ?? null,
      resourceGroup: d.resourceGroup ?? null,
      collectionIds: d.collectionIds ?? [],
    },
    reason: d.reason ?? null,
    note: d.note ?? '',
    saved: d.saved,
  };
}

/** Everything waiting, newest first. Uncached: it's a short list you act on. */
export async function getCaptures(): Promise<Capture[]> {
  const docs = await writeClient.fetch<(CaptureDoc & { saved: boolean })[]>(
    `*[${WAITING}] | order(capturedAt desc) { ..., "saved": count(*[_type == "elements" && url == ^.url]) > 0 }`,
  );
  return docs.map(toCapture);
}

export async function getCaptureCount(): Promise<CaptureCount> {
  return writeClient.fetch<CaptureCount>(`{ "count": count(*[${WAITING}]), "latest": *[${WAITING}] | order(capturedAt desc)[0].capturedAt }`);
}

export async function getCaptureDoc(id: string): Promise<CaptureDoc | null> {
  if (!CAPTURE_ID_RE.test(id)) return null;
  return writeClient.fetch<CaptureDoc | null>(`*[_type == "capture" && _id == $id][0]`, { id });
}

/** Delete pictures and files nothing else uses. Sanity refuses while another document still points at one. */
async function deleteAssets(refs: (string | null)[]) {
  for (const ref of refs) if (ref) await writeClient.delete(ref).catch(() => {});
}

/** Clear out what was removed more than a day ago. */
export async function purgeRemoved() {
  const before = new Date(Date.now() - KEEP_REMOVED_MS).toISOString();
  const old = await writeClient.fetch<CaptureDoc[]>(`*[_type == "capture" && defined(removedAt) && removedAt < $before][0...20]`, { before });
  for (const d of old) {
    await writeClient.delete(d._id);
    await deleteAssets([refOf(d.image), refOf(d.file)]);
  }
}

/** The media address in a post that matches the video picked, or the post's first video. */
function videoIn(meta: IngestMetadata | null, posterUrl?: string) {
  const videos = meta?.media.filter((m) => m.videoUrl) ?? [];
  const key = (u?: string | null) => {
    try {
      return u ? new URL(u).pathname.replace(/\.[a-z]+$/i, '') : null;
    } catch {
      return null;
    }
  };
  const poster = key(posterUrl);
  return videos.find((m) => poster && key(m.imageUrl) === poster) ?? videos[0] ?? null;
}

/**
 * The slow part of saving, after the extension has had its answer: copy the original
 * picture or video, read who made it, and have Claude suggest where it goes. Every step
 * can fail without losing the capture: it always has its screenshot and its link.
 */
export async function finishCapture(id: string) {
  const doc = await getCaptureDoc(id);
  if (!doc || doc.removedAt) return;
  const set: Partial<CaptureDoc> = {};
  const retired: (string | null)[] = [];

  try {
    const source = classify(new URL(doc.url));
    const meta = await fetchMetadata(doc.url).catch(() => null);

    if (doc.kind === 'picture' && doc.mediaUrl && !doc.original) {
      const best = twimgOriginal(doc.mediaUrl)!;
      const fallback = imageFallback(best);
      const got =
        (await fetchMedia(best, 'image', MAX_REMOTE_IMAGE)) ??
        (fallback ? await fetchMedia(fallback, 'image', MAX_REMOTE_IMAGE) : null) ??
        (best !== doc.mediaUrl ? await fetchMedia(doc.mediaUrl, 'image', MAX_REMOTE_IMAGE) : null);
      if (got && IMAGE_ASSET_TYPES.has(got.contentType)) {
        set.image = await uploadAsset('image', { ...got, filename: `capture.${EXT_BY_TYPE[got.contentType]}` });
        set.original = true;
        retired.push(refOf(doc.image));
      } else set.missed = true;
    }

    if (doc.kind === 'video' && !doc.file) {
      const inPost = videoIn(meta, doc.posterUrl);
      const address = inPost?.videoUrl ?? doc.mediaUrl ?? null;
      const got = address ? await fetchMedia(address, 'video', MAX_REMOTE_VIDEO) : null;
      if (got && EXT_BY_TYPE[got.contentType]) {
        set.file = await uploadAsset('file', { ...got, filename: `capture.${EXT_BY_TYPE[got.contentType]}` });
        if (inPost?.reducedTo) set.reducedTo = inPost.reducedTo;
      } else if (source !== 'youtube') set.missed = true;
      // The source's own cover is sharper than a frame caught on screen, and has no player controls on it.
      const cover = inPost?.imageUrl ?? (source === 'youtube' || source === 'vimeo' ? meta?.imageUrl : null);
      if (cover) {
        const fallback = imageFallback(cover);
        const c = (await fetchMedia(cover, 'image', MAX_REMOTE_IMAGE)) ?? (fallback ? await fetchMedia(fallback, 'image', MAX_REMOTE_IMAGE) : null);
        if (c && IMAGE_ASSET_TYPES.has(c.contentType)) {
          set.image = await uploadAsset('image', { ...c, filename: `capture.${EXT_BY_TYPE[c.contentType]}` });
          retired.push(refOf(doc.image));
        }
      }
    }

    // The page's own words come from the browser; a post, a video or a linked page is read here instead.
    const read = meta && (source !== 'web' || doc.linked) ? meta : null;
    const title = read?.title || doc.title;
    if (read) {
      set.title = title;
      if (source !== 'web') set.url = read.url;
    }
    const description = read?.description?.slice(0, 1000) || doc.description || meta?.description?.slice(0, 1000);
    if (description) set.description = description;
    const creator = sanitizeCreator(meta?.creator);
    if (creator) set.creator = creator;

    if (isSuggestConfigured()) {
      const s = await suggest({ ...doc, ...set, title }, meta).catch((e) => {
        console.error('capture filing', e);
        return null;
      });
      if (s) Object.assign(set, s);
    }
  } catch (e) {
    console.error('capture', e);
  }

  // You may have edited or removed it in the meantime; what you wrote stays.
  const now = await getCaptureDoc(id);
  if (!now) return deleteAssets([refOf(set.image), refOf(set.file)]);
  if (now.touched) for (const k of ['title', 'section', 'typeId', 'resourceGroup', 'collectionIds'] as const) delete set[k];
  const clear = now.touched ? [] : (['typeId', 'resourceGroup'] as const).filter((k) => 'section' in set && !set[k]);
  const fields = Object.fromEntries(Object.entries(set).filter(([, v]) => v !== undefined && v !== null));
  await writeClient
    .patch(id)
    .set({ ...fields, status: 'ready' })
    .unset(['filingSince', ...clear])
    .commit();
  await deleteAssets(retired.filter((r) => r !== refOf(set.image)));
}

async function suggest(d: CaptureDoc, meta: IngestMetadata | null): Promise<Partial<CaptureDoc>> {
  const { types, collections } = await getTaxonomy();
  const picture = imageRefToCdn(refOf(d.image));
  const got = picture ? await fetchMedia(picture, 'image', 3.5 * 1024 * 1024) : null;
  const s = await suggestFiling(
    {
      title: d.title,
      url: d.url,
      host: hostOf(d.url),
      siteName: d.siteName ?? meta?.siteName ?? null,
      author: meta?.author ?? null,
      description: d.description ?? null,
      fileName: null,
      mediaKind: {
        page: 'link (the image is a screenshot of the page)',
        section: 'image (cropped from a screenshot of the page: file what it shows)',
        picture: 'image picked from the page',
        video: 'video picked from the page',
      }[d.kind],
      image: got ? { mediaType: 'image/jpeg', data: got.buffer.toString('base64') } : null,
    },
    types,
    collections,
  );
  return {
    title: s.title || d.title,
    section: s.section,
    typeId: types.find((t) => t.slug === s.typeSlug)?.id,
    resourceGroup: s.resourceGroup ?? undefined,
    collectionIds: s.collectionSlugs.map((slug) => collections.find((c) => c.slug === slug)?.id).filter((c): c is string => Boolean(c)),
    reason: s.reason,
  };
}

/** A copy small enough for Claude to look at, made by Sanity. */
function imageRefToCdn(ref: string | null) {
  const m = ref?.match(/^image-([A-Za-z0-9]+-\d+x\d+)-([a-z0-9]+)$/);
  if (!m || m[2] === 'svg') return null;
  return `https://cdn.sanity.io/images/${process.env.NEXT_PUBLIC_SANITY_PROJECT_ID}/${process.env.NEXT_PUBLIC_SANITY_DATASET}/${m[1]}.${m[2]}?w=1200&h=1200&fit=max&fm=jpg&q=82`;
}

export type AddResult = { added: { from: string; id: string }[]; skipped: string[] };

/**
 * Move captures into the library. Anything still working, or with no Type (or Resources
 * group), stays in the queue. The item takes the capture's own id, so adding twice can't
 * make two.
 */
export async function addCaptures(ids: string[]): Promise<AddResult> {
  const { types, collections } = await getTaxonomy();
  const docs = await writeClient.fetch<CaptureDoc[]>(`*[${WAITING} && _id in $ids] | order(capturedAt asc)`, { ids });
  const added: AddResult['added'] = [];
  const start = Date.now();

  for (const [i, d] of docs.entries()) {
    const section = d.section === 'resources' ? 'resources' : 'library';
    const typeId = types.find((t) => t.id === d.typeId)?.id ?? null;
    const resourceGroup = RESOURCE_GROUPS.includes(d.resourceGroup as (typeof RESOURCE_GROUPS)[number]) ? d.resourceGroup! : null;
    if (d.status !== 'ready' || (section === 'library' ? !typeId : !resourceGroup)) continue;

    const id = d._id.slice('capture.'.length);
    const extOf = (f?: AssetField) => refOf(f)?.split('-').pop() ?? null;
    const isYouTube = d.kind === 'video' && !d.file && classify(new URL(d.url)) === 'youtube';
    const fileType = d.file ? extOf(d.file)! : isYouTube ? 'youtube' : d.kind === 'page' || d.kind === 'video' || !d.image ? 'url' : extOf(d.image)!;
    await writeClient
      .transaction()
      .createIfNotExists(
        newElement({
          id,
          title: d.title,
          fileType,
          url: d.url,
          description: d.description,
          claudeNote: d.reason,
          creator: sanitizeCreator(d.creator),
          image: d.file ? null : d.image,
          file: d.file,
          thumbnail: d.file ? d.image : null,
          reducedTo: d.reducedTo,
          section,
          typeId,
          resourceGroup,
          collectionIds: (d.collectionIds ?? []).filter((c) => collections.some((x) => x.id === c)),
          note: d.note,
          // The order they were saved in, a moment apart, so the newest leads the library.
          addedAt: new Date(start + i).toISOString(),
        }),
      )
      .delete(d._id)
      .commit();
    added.push({ from: d._id, id });
  }

  if (added.length) revalidateTag('library');
  return { added, skipped: ids.filter((x) => !added.some((a) => a.from === x)) };
}
