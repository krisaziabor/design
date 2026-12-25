import type { Metadata } from 'next';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import ElementPage from '@/app/components/element/ElementPage';
import { getLibraryData, getResourceItems } from '@/app/lib/library';
import { KIND_LABELS, type ItemKind } from '@/app/lib/library-types';
import { relatedFor } from '@/app/lib/related';
import { readSeed, shuffleStacked } from '@/app/lib/shuffle';
import { stackBySource } from '@/app/lib/source-group';

export const revalidate = 60;

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;

/** Shared by the metadata and the page, so one request reads the library once. */
const load = cache(async (id: string) => {
  const [library, resources] = await Promise.all([getLibraryData(), getResourceItems()]);
  const inLibrary = library.items.find((it) => it.id === id);
  const item = inLibrary ?? resources.find((it) => it.id === id) ?? null;
  return { library, resources, item, isResource: !inLibrary };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { item } = await load(id);
  return { title: item?.title ?? 'Item' };
}

/** One item on its own page. Prev / next walk the same filtered list the Library showed. */
export default async function Page({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const { library, resources, item, isResource } = await load(id);
  if (!item) notFound();

  const typeSlug = one(sp.type);
  const collectionSlug = one(sp.collection);
  const kind = one(sp.kind) as ItemKind | null;
  const type = library.types.find((t) => t.slug === typeSlug) ?? null;
  const collection = library.collections.find((c) => c.slug === collectionSlug) ?? null;

  const list = isResource
    ? resources
    : library.items.filter(
        (it) =>
          (!type || it.typeId === type.id) &&
          (!collection || it.collectionIds.includes(collection.id)) &&
          (!kind || it.kind === kind),
      );
  // Items from one source sit together, so prev / next steps through a post's images in order.
  const seed = isResource ? null : readSeed(one(sp.shuffle));
  const inOrder = (items: typeof list) => {
    const s = stackBySource(items);
    return seed ? shuffleStacked(s, seed).expanded : s.expanded;
  };
  const filtered = inOrder(list);
  let index = filtered.findIndex((it) => it.id === item.id);
  // Arrived with filters that don't include this item: walk the whole library instead.
  const whole = index >= 0 ? null : inOrder(isResource ? resources : library.items);
  const walk = whole ?? filtered;
  if (index < 0) index = walk.findIndex((it) => it.id === item.id);
  const all = stackBySource(isResource ? resources : library.items);
  const stack = all.stacks.get(all.leadOf.get(item.id) ?? item.id) ?? null;
  const own = new Set(stack?.map((it) => it.id) ?? []);

  const label = isResource
    ? 'Resources'
    : index >= 0 && walk === filtered
      ? [type?.name, collection?.name, kind ? KIND_LABELS[kind] : null].filter(Boolean).join(' · ') || null
      : null;

  const query = new URLSearchParams();
  if (walk === filtered && !isResource) {
    if (typeSlug) query.set('type', typeSlug);
    if (collectionSlug) query.set('collection', collectionSlug);
    if (kind) query.set('kind', kind);
  }
  if (seed) query.set('shuffle', seed);

  return (
    <ElementPage
      item={item}
      prevId={index > 0 ? walk[index - 1].id : null}
      nextId={index >= 0 && index < walk.length - 1 ? walk[index + 1].id : null}
      neighbors={index >= 0 ? [walk[index + 1], walk[index - 1]].filter(Boolean) : []}
      position={index >= 0 ? { index, total: walk.length, label } : null}
      query={query.toString()}
      isResource={isResource}
      related={relatedFor(item, [...library.items, ...resources].filter((it) => !own.has(it.id)), library.collections)}
      stack={stack}
      types={library.types}
      collections={library.collections}
    />
  );
}
