import type { Metadata } from 'next';
import ReviewView from '@/app/components/review/ReviewView';
import { getCaptures } from '@/app/lib/captures';
import { getPendingAccess } from '@/app/lib/share';
import { getLibraryData } from '@/app/lib/library';

export const metadata: Metadata = { title: 'Review' };
export const dynamic = 'force-dynamic';

/** What's waiting for a decision: people asking to see something shared, and what the Chrome extension saved. */
export default async function ReviewPage() {
  const [captures, library, requests] = await Promise.all([getCaptures(), getLibraryData(), getPendingAccess()]);
  return <ReviewView captures={captures} requests={requests} types={library.types} collections={library.collections} />;
}
