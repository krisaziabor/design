import 'server-only';
import { clientNoCdn as client } from '@/sanity/lib/client-no-cdn';
import { introFromBlocks, isCollectionLayout } from './collection-page';
import type { LibraryData, LibraryItem, ItemKind } from './library-types';

/**
 * Server-side library loader. Returns a lean, pre-shaped list so the home page
 * can render on first paint without the browser querying Sanity.
 * Cached for 60s in Next's data cache.
 */

export const ITEM_FIELDS = `
    _id, fileType, fileName, url, "links": coalesce(links, []), caption, claudeNote, look, dateAdded, resourceGroup, stackOrder, reducedTo, onSignIn,
    "creator": creator{ name, handle, url },
    "imageRef": image.asset._ref,
    "thumbRef": thumbnail.asset._ref,
    "fileRef": file.asset._ref,
    "typeId": libraryType._ref,
    "collectionIds": collections[]._ref,
    "palette": coalesce(image.asset, thumbnail.asset)->metadata.palette{
      "s": [dominant, vibrant, muted, darkVibrant, darkMuted, lightVibrant, lightMuted][population > 0].background
    }.s,
    "picked": comments[].colors[],
    "noteText": comments[defined(text)].text,
    "noteCount": count(comments[defined(text) || defined(region) || count(colors) > 0 || defined(end)])`;

/** Library section: everything not explicitly moved to Resources. */
/** Uploaded, or something that never has a file: a link, or a video that stays on YouTube. */
export const IN = `_type == "elements" && (fileUploaded == true || (defined(url) && fileType in ["url", "youtube"]))`;
const LIBRARY_FILTER = `${IN} && section != "resources"`;
const RESOURCES_FILTER = `${IN} && section == "resources"`;

const QUERY = `{
  "items": *[${LIBRARY_FILTER}] | order(dateAdded desc) {${ITEM_FIELDS}},
  "types": *[_type == "libraryType"] | order(order asc) {
    _id, name, "slug": slug.current, summary, unit, verb, referenceFor, examples,
    "count": count(*[${LIBRARY_FILTER} && libraryType._ref == ^._id])
  },
  "collections": *[_type == "collection"] | order(name asc) {
    _id, name, "slug": slug.current, description, kind, intro, "shared": defined(share.tokenHash),
    "count": count(*[${IN} && references(^._id)])
  },
  "pages": *[_type == "collectionPages" && _id == "collectionPages"][0]{ layout }
}`;

const RESOURCES_QUERY = `*[${RESOURCES_FILTER}] | order(dateAdded desc) {${ITEM_FIELDS}}`;

const THUMB_PARAMS = 'w=640&auto=format&q=90';
const RASTER = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif']);
const VIDEO = new Set(['mp4', 'mov', 'webm']);

/** image-<hash>-<w>x<h>-<ext> → /media/images/<hash>-<w>x<h>.<ext> (+ aspect) */
function imageRefToMedia(ref?: string | null): { src: string; original: string; aspect: number } | null {
  const m = ref?.match(/^image-([A-Za-z0-9]+)-(\d+)x(\d+)-([a-z0-9]+)$/);
  if (!m) return null;
  const [, hash, w, h, ext] = m;
  const original = `/media/images/${hash}-${w}x${h}.${ext}`;
  return { src: `${original}?${THUMB_PARAMS}`, original, aspect: Number(w) / Number(h) };
}

/** file-<hash>-<ext> → /media/files/<hash>.<ext> */
function fileRefToMedia(ref?: string | null): string | null {
  const m = ref?.match(/^file-([A-Za-z0-9]+)-([a-z0-9]+)$/);
  return m ? `/media/files/${m[1]}.${m[2]}` : null;
}

function kindOf(fileType: string): ItemKind {
  const t = fileType.toLowerCase();
  if (t === 'url') return 'link';
  if (t === 'youtube' || VIDEO.has(t)) return 'video';
  if (t === 'pdf') return 'pdf';
  if (t === 'gif') return 'gif';
  if (t === 'svg' || RASTER.has(t)) return 'image';
  return 'other';
}

function titleOf(raw: { fileName?: string; url?: string; caption?: string }): string {
  const name = raw.fileName?.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/^copy_/, '').trim();
  if (name) return name;
  if (raw.url) {
    try {
      return new URL(raw.url).hostname.replace(/^www\./, '');
    } catch {}
  }
  return raw.caption || 'Untitled';
}

export function toItem(r: any): LibraryItem {
  const fileType = String(r.fileType || '').toLowerCase();
  const kind = kindOf(fileType);
  const image = imageRefToMedia(r.imageRef) ?? imageRefToMedia(r.thumbRef);
  const file = fileRefToMedia(r.fileRef);

  let thumb: string | null = image?.src ?? null;
  // No resizable image yet: fall back to the original file for still images.
  if (!thumb && file && (RASTER.has(fileType) || fileType === 'gif' || fileType === 'svg')) thumb = file;

  return {
    id: r._id,
    kind,
    fileType,
    title: titleOf(r),
    url: r.url || null,
    links: Array.isArray(r.links) ? r.links.filter((l: unknown) => typeof l === 'string') : [],
    thumb,
    resizable: Boolean(image),
    image: image?.original ?? null,
    file,
    caption: r.caption || null,
    claudeNote: r.claudeNote || null,
    look: r.look || null,
    creator: r.creator && (r.creator.name || r.creator.handle || r.creator.url)
      ? { name: r.creator.name || null, handle: r.creator.handle || null, url: r.creator.url || null }
      : null,
    video: VIDEO.has(fileType) ? file : null,
    reducedTo: typeof r.reducedTo === 'number' ? r.reducedTo : null,
    onSignIn: r.onSignIn === true,
    aspect: image?.aspect ?? null,
    typeId: r.typeId || null,
    collectionIds: (r.collectionIds || []).filter(Boolean),
    colors: [...new Set<string>((r.palette || []).filter((c: unknown) => typeof c === 'string'))],
    picked: [...new Set<string>((r.picked || []).filter((c: unknown) => typeof c === 'string'))],
    noteCount: r.noteCount ?? 0,
    noteText: (r.noteText || []).filter((t: unknown) => typeof t === 'string' && t.trim()),
    resourceGroup: r.resourceGroup || null,
    dateAdded: r.dateAdded || null,
    stackOrder: typeof r.stackOrder === 'number' ? r.stackOrder : null,
  };
}

// Uncached Sanity API (not its CDN): Next's cache already holds this for 60s, and edits
// revalidate the 'library' tag, so the next read must see them immediately.
export const FETCH_OPTS = { next: { revalidate: 60, tags: ['library'] } };

export async function getLibraryData(): Promise<LibraryData> {
  const raw = await client.fetch(QUERY, {}, FETCH_OPTS);
  return {
    items: raw.items.map(toItem),
    types: raw.types.map((t: any) => ({
      id: t._id,
      slug: t.slug,
      name: t.name,
      summary: t.summary || null,
      unit: t.unit || null,
      verb: t.verb || null,
      referenceFor: t.referenceFor || null,
      examples: t.examples || [],
      count: t.count,
    })),
    collections: raw.collections.map((c: any) => ({
      id: c._id,
      slug: c.slug,
      name: c.name,
      description: c.description || null,
      kind: c.kind === 'project' ? 'project' : 'theme',
      count: c.count,
      intro: introFromBlocks(c.intro),
      shared: c.shared === true,
    })),
    collectionLayout: isCollectionLayout(raw.pages?.layout) ? raw.pages.layout : 'together',
  };
}

export async function getResourceItems(): Promise<LibraryItem[]> {
  const raw = await client.fetch(RESOURCES_QUERY, {}, FETCH_OPTS);
  return raw.map(toItem);
}
