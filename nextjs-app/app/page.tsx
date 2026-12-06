import { Suspense } from 'react';
import { getLibraryData } from '@/app/lib/library';
import LibraryHome from '@/app/components/library/LibraryHome';

// Library data is cached for 60s (see getLibraryData); pages stay behind auth in middleware.
export const revalidate = 60;

export default async function Page() {
  const data = await getLibraryData();
  return (
    <Suspense>
      <LibraryHome data={data} />
    </Suspense>
  );
}
