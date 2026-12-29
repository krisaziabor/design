import { Suspense } from 'react';
import { getLibraryData, getResourceItems } from '@/app/lib/library';
import LibraryHome from '@/app/components/library/LibraryHome';

// Library data is cached for 60s (see getLibraryData); pages stay behind auth in middleware.
export const revalidate = 60;

export default async function Page() {
  const [data, all] = await Promise.all([getLibraryData(), getResourceItems()]);
  // Only what it takes to find one, link to it and file it.
  const resources = all.map(({ id, title, url, caption, look, noteText, resourceGroup, fileType, collectionIds }) => ({ id, title, url, caption, look, noteText, resourceGroup, fileType, collectionIds }));
  // Those in a collection show on its page, pictures and all.
  const filed = all.filter((it) => it.collectionIds.length > 0);
  return (
    <Suspense>
      <LibraryHome data={data} resources={resources} filed={filed} />
    </Suspense>
  );
}
