import type { Metadata } from 'next';
import ReviewView from '@/app/components/review/ReviewView';
import { getCaptures } from '@/app/lib/captures';
import { getLibraryData } from '@/app/lib/library';

export const metadata: Metadata = { title: 'Review' };
export const dynamic = 'force-dynamic';

/** What the Chrome extension saved, waiting to be checked and added. */
export default async function ReviewPage() {
  const [captures, library] = await Promise.all([getCaptures(), getLibraryData()]);
  return <ReviewView captures={captures} types={library.types} collections={library.collections} />;
}
