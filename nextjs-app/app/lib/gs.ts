import 'server-only';
import { sourceKey } from './source-group';

/**
 * Work kept in the GS collection never shows to anyone but the owner on a surface where
 * things aren't picked one at a time (the sign-in page, a shared research page). Neither
 * does anything saved from the same source as something in it. Check when showing, not
 * only when choosing, so filing an item in GS later takes it down.
 */
export const GS_COLLECTIONS = `*[_type == "collection" && (_id == "collection-gs" || slug.current == "gs" || lower(name) in ["gs", "goldman sachs"])]._id`;
export const GS_URLS = `*[_type == "elements" && count(collections[_ref in ${GS_COLLECTIONS}]) > 0 && defined(url)].url`;
/** For an item projection: whether the item itself is in GS. */
export const GS_FLAG = `count(collections[_ref in ${GS_COLLECTIONS}]) > 0`;

export type GsRow = { url: string | null; gs: boolean };
export const inGs = (r: GsRow, gsUrls: string[]) => {
  const key = sourceKey(r.url);
  return r.gs || Boolean(key && gsUrls.some((u) => sourceKey(u) === key));
};
