import 'server-only';
import { writeClient } from '@/sanity/lib/write-client';
import { imageRefToUrl } from './notes';

export type IdeaKind = 'feature' | 'fix' | 'polish';
/** Open (to do), doing (in progress, often a bigger one being tested), done. */
export type IdeaStatus = 'open' | 'doing' | 'done';
export type Idea = {
  id: string;
  text: string;
  kind: IdeaKind;
  page: string | null;
  status: IdeaStatus;
  createdAt: string;
  doneAt: string | null;
  /** The library item the page was showing (an item page, or ?preview= on the grid). */
  item: IdeaItem | null;
};

export type IdeaItem = {
  id: string;
  title: string;
  type: string | null;
  collections: string[];
  source: string | null;
  /** Small /media thumbnail. */
  thumb: string | null;
};

/** The item id a page shows: /elements/<id>, or ?preview=<id> on the Library. */
export function itemIdOf(page: string | null): string | null {
  if (!page) return null;
  try {
    const u = new URL(page, 'https://x.invalid');
    return u.pathname.match(/^\/elements\/([\w.-]+)/)?.[1] ?? u.searchParams.get('preview');
  } catch {
    return null;
  }
}

export const IDEA_KINDS: IdeaKind[] = ['feature', 'fix', 'polish'];

/** Every idea, open ones first, newest first. Uncached: it's a short list you act on. */
export async function getIdeas(): Promise<Idea[]> {
  const rows = await writeClient.fetch<Omit<Idea, 'item'>[]>(
    `*[_type == "idea" && !(_id in path("drafts.**"))] | order(createdAt desc) {
      "id": _id, text, "kind": coalesce(kind, "feature"), page, "status": coalesce(status, "open"), createdAt, doneAt
    }`
  );
  const ids = [
    ...new Set(rows.map((r) => itemIdOf(r.page)).filter((id): id is string => Boolean(id))),
  ];
  const byId = await itemsById(ids);
  const withItems = rows.map((r) => ({ ...r, item: byId.get(itemIdOf(r.page) ?? '') ?? null }));
  const order = { doing: 0, open: 1, done: 2 } as const;
  return withItems.sort((a, b) => (order[a.status] ?? 1) - (order[b.status] ?? 1));
}

/** Library items by id, as an idea shows them. */
export async function itemsById(ids: string[]): Promise<Map<string, IdeaItem>> {
  const items = ids.length
    ? await writeClient.fetch<
        {
          _id: string;
          fileName?: string;
          caption?: string;
          url?: string;
          type?: string;
          collections?: string[];
          image?: string;
        }[]
      >(
        `*[_type == "elements" && _id in $ids]{ _id, fileName, caption, url, "type": libraryType->name, "collections": collections[]->name, "image": coalesce(thumbnail.asset._ref, image.asset._ref) }`,
        { ids }
      )
    : [];
  const byId = new Map(
    items.map((it) => {
      const name = it.fileName
        ?.replace(/\.[a-z0-9]{2,5}$/i, '')
        .replace(/^copy_/, '')
        .trim();
      return [
        it._id,
        {
          id: it._id,
          title: name || it.caption || it.url || 'Untitled',
          type: it.type ?? null,
          collections: (it.collections ?? []).filter(Boolean),
          source: it.url ?? null,
          thumb: imageRefToUrl(it.image) ? `${imageRefToUrl(it.image)}?w=96&auto=format` : null,
        } satisfies IdeaItem,
      ];
    })
  );
  return byId;
}

/** The Research brief a page shows (/research?b=<id>), by title. */
export async function briefTitleOf(page: string | null): Promise<string | null> {
  if (!page?.startsWith('/research')) return null;
  const id = new URL(page, 'https://x.invalid').searchParams.get('b');
  if (!id || !/^mobbinBrief-[a-f0-9-]{36}$/.test(id)) return null;
  return writeClient.fetch<string | null>(`*[_type == "mobbinBrief" && _id == $id][0].title`, { id });
}
