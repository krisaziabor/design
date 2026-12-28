import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/app/lib/auth/server';
import SharedResearchView from '@/app/components/share/SharedResearchView';
import { sharedResearch } from '@/app/lib/share-research';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Preview' };

/** How a brief looks to whoever it's shared with, without using up a link. `?brief=0` leaves its own words out. */
export default async function PaperPreview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ brief?: string }> }) {
  if (!(await getSession())) redirect('/signin');
  const [{ id }, { brief }] = await Promise.all([params, searchParams]);
  const research = await sharedResearch(id, brief !== '0');
  if (!research) notFound();
  return <SharedResearchView research={research} media="/media/images" preview access={<p className="max-w-[380px] text-muted">On a shared link, this says how long is left and takes requests for more time.</p>} />;
}
