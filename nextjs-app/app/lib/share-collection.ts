import 'server-only';
import { createHmac } from 'node:crypto';
import { clientNoCdn } from '@/sanity/lib/client-no-cdn';
import { writeClient } from '@/sanity/lib/write-client';
import { inOrder, introFromBlocks, type CollectionPage } from './collection-page';
import { FETCH_OPTS, IN, ITEM_FIELDS, toItem } from './library';
import type { LibraryItem } from './library-types';
import { NOTES_FIELD, toNotes, type RawNote } from './notes';
import { newSecret, sha256, TOKEN_RE } from './share';

/**
 * A collection's link. Unlike a link to one item, it's for anyone who has it, on any
 * device, until it's turned off, and it always shows the collection as it is now.
 *
 * There's one per collection, and the owner can copy it again at any point, so it can't be
 * forgotten the way a one-time link is. It isn't kept either: the token is worked out from
 * a random nonce on the collection and this site's own secret, and only its SHA-256 is
 * stored. Turning the link off drops the nonce, so turning it on again makes a new one.
 */

const tokenFor = (id: string, nonce: string) => {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET is not set');
  return createHmac('sha256', secret).update(`collection:${id}:${nonce}`).digest('base64url');
};

type Stored = { _id: string; share: { nonce?: string; tokenHash?: string } | null };
const stored = (id: string) => writeClient.fetch<Stored | null>(`*[_type == "collection" && _id == $id][0]{ _id, share }`, { id }, { cache: 'no-store' });

export type CollectionLink = { on: boolean; /** Null while off, or when it was made with another secret and can't be worked out here. */ token: string | null };

const linkOf = (d: Stored): CollectionLink => {
  if (!d.share?.nonce || !d.share.tokenHash) return { on: false, token: null };
  const token = tokenFor(d._id, d.share.nonce);
  return { on: true, token: sha256(token) === d.share.tokenHash ? token : null };
};

export async function collectionLink(id: string): Promise<CollectionLink | null> {
  const d = await stored(id);
  return d && linkOf(d);
}

/** Turn the link on. If it already is, it stays the same link. */
export async function shareCollection(id: string): Promise<CollectionLink | null> {
  if (!(await stored(id))) return null;
  const nonce = newSecret();
  await writeClient
    .patch(id)
    .setIfMissing({ share: { nonce, tokenHash: sha256(tokenFor(id, nonce)), createdAt: new Date().toISOString() } })
    .commit();
  return collectionLink(id);
}

/** Turn it off: the link stops working at once, for everyone. */
export async function unshareCollection(id: string): Promise<boolean> {
  if (!(await stored(id))) return false;
  await writeClient.patch(id).unset(['share']).commit();
  return true;
}

// ── What it shows ──

type RawItem = Record<string, unknown> & { section: string | null; imageRef?: string; thumbRef?: string; fileRef?: string; notes?: RawNote[] };
type Raw = {
  _id: string;
  slug: string;
  name: string;
  welcome: string | null;
  intro: unknown;
  order: string[];
  items: RawItem[];
  types: { _id: string; name: string }[];
  letter: string | null;
} | null;

const page = (which: string) => `*[_type == "collection" && ${which}][0]{
  _id, "slug": slug.current, name, welcome, intro, "order": coalesce(order, []),
  "items": *[${IN} && ^._id in collections[]._ref] | order(dateAdded desc) { section, ${ITEM_FIELDS}, "notes": ${NOTES_FIELD} },
  "types": *[_type == "libraryType"] | order(order asc) { _id, name },
  // It was called the footer at first, before it moved to the top.
  "letter": *[_type == "collectionPages" && _id == "collectionPages"][0]{ "t": coalesce(letter, footer) }.t
}`;

/** Cached like the library is; every change made on the site clears it, turning a link off included. */
const byToken = (token: string) =>
  TOKEN_RE.test(token) ? clientNoCdn.fetch<Raw>(page('defined(share.tokenHash) && share.tokenHash == $hash'), { hash: sha256(token) }, FETCH_OPTS) : Promise.resolve(null);

/**
 * One item as a visitor gets it: the thing itself and where it's from. How it's filed and
 * what Claude wrote are left out. The notes on it go beside it (see `notesOn`).
 */
function forVisitor(raw: Record<string, unknown>, media: string): LibraryItem {
  const it = toItem(raw);
  const at = (src: string | null) => src && src.replace(/^\/media\//, `${media}/`);
  return {
    ...it,
    thumb: at(it.thumb),
    image: at(it.image),
    file: at(it.file),
    video: at(it.video),
    claudeNote: null,
    look: null,
    noteCount: 0,
    noteText: [],
    colors: [],
    picked: [],
    collectionIds: [],
    onSignIn: false,
  };
}

/** A resource with an address opens there, not here, so its notes would be sent without ever being seen. */
const showsNotes = (x: RawItem) => !(x.section === 'resources' && x.url);

/** An item's notes, their cropped areas at `media`. */
const notesOn = (x: RawItem, media: string) =>
  showsNotes(x) ? toNotes(x.notes ?? []).map((n) => ({ ...n, snapshot: n.snapshot && n.snapshot.replace(/^\/media\//, `${media}/`) })) : [];

/** The page, its media at `media` (`/media` for the owner, `/s/<token>/media` for a visitor). */
function shape(r: NonNullable<Raw>, media: string, item = (x: RawItem) => forVisitor(x, media)): CollectionPage {
  const items = inOrder(r.items.map((x) => ({ ...x, id: x._id as string })), r.order).map((x) => ({ resource: x.section === 'resources', item: item(x) }));
  const here = new Set(items.map((x) => x.item.id));
  const used = new Set(items.map((x) => x.item.typeId));
  return {
    id: r._id,
    slug: r.slug,
    name: r.name,
    welcome: r.welcome || null,
    // Words that led to something since taken out are only words now.
    intro: introFromBlocks(r.intro).map((p) => p.map((s) => (s.item && !here.has(s.item) ? { ...s, item: null } : s))),
    letter: r.letter || null,
    designs: items.filter((x) => !x.resource).map((x) => x.item),
    resources: items.filter((x) => x.resource).map((x) => x.item),
    notes: Object.fromEntries(r.items.map((x) => [x._id as string, notesOn(x, media)] as const).filter(([, notes]) => notes.length)),
    types: r.types.filter((t) => used.has(t._id)).map((t) => ({ id: t._id, name: t.name })),
  };
}

/** What a link shows, or null when it's off or never was one. */
export async function sharedCollection(token: string): Promise<CollectionPage | null> {
  const r = await byToken(token);
  return r && shape(r, `/s/${token}/media`);
}

/** The same page for the owner, link or no link. */
export async function collectionPreview(slug: string): Promise<CollectionPage | null> {
  const r = await clientNoCdn.fetch<Raw>(page('slug.current == $slug'), { slug }, { cache: 'no-store' });
  // With how each one looks, which is what finds it when words are being linked.
  return r && shape(r, '/media', (x) => ({ ...forVisitor(x, '/media'), look: toItem(x).look }));
}

const FILE = { images: /^image-([A-Za-z0-9]+-\d+x\d+)-([a-z0-9]+)$/, files: /^file-([A-Za-z0-9]+)-([a-z0-9]+)$/ };

/** Whether a link includes this picture or file: only what's in the collection right now. */
export async function collectionServes(token: string, kind: 'images' | 'files', file: string): Promise<boolean> {
  const r = await byToken(token);
  return Boolean(
    r?.items.some((it) =>
      (kind === 'images' ? [it.imageRef, it.thumbRef, ...(showsNotes(it) ? (it.notes ?? []).map((n) => n.snapshot ?? undefined) : [])] : [it.fileRef]).some((ref) => {
        const m = ref?.match(FILE[kind]);
        return m && `${m[1]}.${m[2]}` === file;
      }),
    ),
  );
}
