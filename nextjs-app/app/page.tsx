import { Suspense } from 'react';
import { getLibraryData, getResourceItems } from '@/app/lib/library';
import LibraryHome from '@/app/components/library/LibraryHome';

// Library data is cached for 60s (see getLibraryData); pages stay behind auth in middleware.
export const revalidate = 60;

export default async function Page() {
  const [data, all] = await Promise.all([getLibraryData(), getResourceItems()]);
  // Only what search needs to find one and link to it.
  const resources = all.map(({ id, title, url, caption, look, noteText, resourceGroup, fileType }) => ({ id, title, url, caption, look, noteText, resourceGroup, fileType }));
  return (
    <Suspense>
      <LibraryHome data={data} resources={resources} />
    </Suspense>
  );
}
