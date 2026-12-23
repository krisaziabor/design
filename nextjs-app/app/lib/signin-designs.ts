import 'server-only';
import { clientNoCdn as client } from '@/sanity/lib/client-no-cdn';
import { sourceKey } from './source-group';

/**
 * The designs on the sign-in page, which anyone can open. An item shows only if you chose
 * it (`onSignIn`), and never if it's in the GS collection or was saved from the same source
 * as something that is. That's checked when choosing, when the page is drawn and again for
 * every picture, so filing an item in GS later takes it down.
 */

export const SIGNIN_MAX = 18;

/** Picture widths the page may ask for: enough for a third of a large retina screen, so text in them stays crisp. */
export const SIGNIN_WIDTHS = [480, 560, 640, 720, 800, 880, 960, 1120, 1280, 1600];

export type SigninDesign = { file: string; aspect: number };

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

/** Still pictures only: a video or site shows its cover. */
function picture(ref: string | null): SigninDesign | null {
  const m = ref?.match(/^image-([A-Za-z0-9]+)-(\d+)x(\d+)-(jpg|jpeg|png|webp)$/);
  return m ? { file: `${m[1]}-${m[2]}x${m[3]}.${m[4]}`, aspect: Number(m[2]) / Number(m[3]) } : null;
}

/** What the sign-in page may show. Empty if Sanity can't be reached: signing in must always work. */
export async function getSigninDesigns(): Promise<SigninDesign[]> {
  try {
    const r = await client.fetch<{ items: (Row & { ref: string | null })[]; gsUrls: string[] }>(
      `{
        "items": *[_type == "elements" && onSignIn == true] | order(dateAdded desc) { url, "gs": count(collections[_ref in ${GS_COLLECTIONS}]) > 0, "ref": coalesce(image.asset._ref, thumbnail.asset._ref) },
        "gsUrls": ${GS_URLS}
      }`,
      {},
      { next: { revalidate: 60, tags: ['library'] }, signal: AbortSignal.timeout(4000) },
    );
    return r.items
      .filter((x) => !inGs(x, r.gsUrls))
      .flatMap((x) => picture(x.ref) ?? [])
      .slice(0, SIGNIN_MAX);
  } catch (e) {
    console.error('sign-in designs', e);
    return [];
  }
}
