import 'server-only';
import { client } from '@/sanity/lib/client';
import type { LibraryData, LibraryItem, ItemKind } from './library-types';

/**
 * Server-side library loader. Returns a lean, pre-shaped list so the home page
 * can render on first paint without the browser querying Sanity.
 * Cached for 60s in Next's data cache.
 */

const QUERY = `{
  "items": *[_type == "elements" && fileUploaded == true] | order(dateAdded desc) {
    _id, fileType, fileName, url, caption, dateAdded,
    "imageRef": image.asset._ref,
    "thumbRef": thumbnail.asset._ref,
    "fileRef": file.asset._ref,
    "categoryId": mainCategory._ref,
    "subIds": subCategories[]._ref,
    "projectIds": connectedProjects[]._ref
  },
  "categories": *[_type == "category"] | order(name asc) {
    _id, name, description,
    "count": count(*[_type == "elements" && fileUploaded == true && mainCategory._ref == ^._id])
  },
  "subcategories": *[_type == "subcategory"] | order(name asc) {
    _id, name, "parentId": parentCategory._ref,
    "count": count(*[_type == "elements" && fileUploaded == true && references(^._id)])
  },
  "projects": *[_type == "project"] | order(name asc) {
    _id, name,
    "count": count(*[_type == "elements" && fileUploaded == true && references(^._id)])
  }
}`;

const THUMB_PARAMS = 'w=640&auto=format&q=75';
const RASTER = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif']);
const VIDEO = new Set(['mp4', 'mov', 'webm']);

/** image-<hash>-<w>x<h>-<ext> → /media/images/<hash>-<w>x<h>.<ext> (+ aspect) */
function imageRefToMedia(ref?: string | null): { src: string; aspect: number } | null {
  const m = ref?.match(/^image-([A-Za-z0-9]+)-(\d+)x(\d+)-([a-z0-9]+)$/);
  if (!m) return null;
  const [, hash, w, h, ext] = m;
  return { src: `/media/images/${hash}-${w}x${h}.${ext}?${THUMB_PARAMS}`, aspect: Number(w) / Number(h) };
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

export async function getLibraryData(): Promise<LibraryData> {
  const raw = await client.fetch(QUERY, {}, { stega: false, next: { revalidate: 60, tags: ['library'] } });

  const items: LibraryItem[] = raw.items.map((r: any) => {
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
      thumb,
      resizable: Boolean(image),
      video: VIDEO.has(fileType) ? file : null,
      aspect: image?.aspect ?? null,
      categoryId: r.categoryId || null,
      subIds: (r.subIds || []).filter(Boolean),
      projectIds: (r.projectIds || []).filter(Boolean),
      dateAdded: r.dateAdded || null,
    };
  });

  return {
    items,
    categories: raw.categories.map((c: any) => ({ id: c._id, name: c.name, description: c.description || null, count: c.count })),
    subcategories: raw.subcategories.map((s: any) => ({ id: s._id, name: s.name, parentId: s.parentId || null, count: s.count })),
    projects: raw.projects.map((p: any) => ({ id: p._id, name: p.name, count: p.count })),
  };
}
