import 'server-only';
import { clientNoCdn as client } from '@/sanity/lib/client-no-cdn';
import type { WallDesign } from '@/app/signin/wall-layout';
import { sourceKey } from './source-group';

/**
 * The designs on the sign-in page, which anyone can open. An item shows only if you chose
 * it (`onSignIn`), and never if it's in the GS collection or was saved from the same source
 * as something that is. That's checked when choosing, when the page is drawn and again for
 * every picture, so filing an item in GS later takes it down.
 */

export const SIGNIN_MAX = 18;

/** Bigger videos show their cover: visitors shouldn't have to download them. */
const SIGNIN_VIDEO_MAX = 40 * 1024 * 1024;

const GS_COLLECTIONS = `*[_type == "collection" && (_id == "collection-gs" || slug.current == "gs" || lower(name) in ["gs", "goldman sachs"])]._id`;
const GS_URLS = `*[_type == "elements" && count(collections[_ref in ${GS_COLLECTIONS}]) > 0 && defined(url)].url`;

type Row = { url: string | null; gs: boolean };
const inGs = (r: Row, gsUrls: string[]) => {
  const key = sourceKey(r.url);
  return r.gs || Boolean(key && gsUrls.some((u) => sourceKey(u) === key));
};

/** Why an item can't be shown, or null when it can. Read fresh, never from the cache. */
export async function signinBlock(id: string): Promise<'missing' | 'gs' | 'picture' | 'full' | null> {
  const r = await client.fetch<{ item: (Row & { ref: string | null }) | null; gsUrls: string[]; chosen: number }>(
    `{
      "item": *[_type == "elements" && _id == $id][0]{ url, "gs": count(collections[_ref in ${GS_COLLECTIONS}]) > 0, "ref": coalesce(image.asset._ref, thumbnail.asset._ref) },
      "gsUrls": ${GS_URLS},
      "chosen": count(*[_type == "elements" && onSignIn == true && _id != $id])
    }`,
    { id },
    { cache: 'no-store' },
  );
  if (!r.item) return 'missing';
  if (inGs(r.item, r.gsUrls)) return 'gs';
  if (!picture(r.item.ref)) return 'picture';
  return r.chosen >= SIGNIN_MAX ? 'full' : null;
}

/** The still picture: a video or site's cover. */
function picture(ref: string | null): { file: string; aspect: number } | null {
  const m = ref?.match(/^image-([A-Za-z0-9]+)-(\d+)x(\d+)-(jpg|jpeg|png|webp)$/);
  return m ? { file: `${m[1]}-${m[2]}x${m[3]}.${m[4]}`, aspect: Number(m[2]) / Number(m[3]) } : null;
}

function video(f: { ref: string | null; size: number | null } | null): string | undefined {
  const m = f?.ref?.match(/^file-([A-Za-z0-9]+)-(mp4|webm|mov)$/);
  return m && f?.size && f.size <= SIGNIN_VIDEO_MAX ? `${m[1]}.${m[2]}` : undefined;
}

type Shown = Row & {
  _id: string;
  title: string | null;
  ref: string | null;
  file: { ref: string | null; size: number | null } | null;
  place: { column?: number; row?: number } | null;
};

/**
 * What the sign-in page may show. Empty if Sanity can't be reached: signing in must always work.
 * `fresh` skips the cache, for arranging them.
 */
export async function getSigninDesigns({ fresh = false } = {}): Promise<WallDesign[]> {
  try {
    const r = await client.fetch<{ items: Shown[]; gsUrls: string[] }>(
      `{
        "items": *[_type == "elements" && onSignIn == true] | order(dateAdded desc) { _id, "title": fileName, "file": { "ref": file.asset._ref, "size": file.asset->size }, "place": signInPlace, url, "gs": count(collections[_ref in ${GS_COLLECTIONS}]) > 0, "ref": coalesce(image.asset._ref, thumbnail.asset._ref) },
        "gsUrls": ${GS_URLS}
      }`,
      {},
      { ...(fresh ? { cache: 'no-store' as const } : { next: { revalidate: 60, tags: ['library'] } }), signal: AbortSignal.timeout(4000) },
    );
    return r.items
      .filter((x) => !inGs(x, r.gsUrls))
      .flatMap((x) => {
        const p = picture(x.ref);
        if (!p) return [];
        const { column, row } = x.place ?? {};
        return {
          ...p,
          id: x._id,
          title: x.title ?? 'Untitled',
          video: video(x.file),
          place: typeof column === 'number' && typeof row === 'number' ? { column, row } : undefined,
        };
      })
      .slice(0, SIGNIN_MAX);
  } catch (e) {
    console.error('sign-in designs', e);
    return [];
  }
}
