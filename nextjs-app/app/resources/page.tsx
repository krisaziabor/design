import type { Metadata } from 'next';
import ResourcesView from '@/app/components/resources/ResourcesView';
import { getLibraryData, getResourceItems } from '@/app/lib/library';
import { RESOURCE_GROUPS } from '@/app/lib/library-types';
import { RESOURCE_GROUP_DEFS } from '@/app/lib/dictionary';

export const metadata: Metadata = { title: 'Resources' };
export const revalidate = 60;

/** Things you read or use rather than look at: grouped lists, opening the source directly. */
export default async function ResourcesPage() {
  // Library data gives the Add tray its Types, Collections and the duplicate check.
  const [items, library] = await Promise.all([getResourceItems(), getLibraryData()]);
  const groups = RESOURCE_GROUPS.map((g) => ({
    name: g,
    definition: RESOURCE_GROUP_DEFS[g] ?? null,
    items: items.filter((it) => it.resourceGroup === g),
  })).filter((g) => g.items.length > 0);
  const existingUrls = Array.from(
    new Set([...library.items, ...items].map((i) => i.url).filter((u): u is string => Boolean(u))),
  );

  return (
    <ResourcesView
      groups={groups}
      total={items.length}
      types={library.types}
      collections={library.collections}
      existingUrls={existingUrls}
    />
  );
}
