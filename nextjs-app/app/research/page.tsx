import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getMobbinData } from '@/app/lib/mobbin';
import MobbinHome from '@/app/components/mobbin/MobbinHome';

export const metadata: Metadata = { title: 'Research' };
export const dynamic = 'force-dynamic';

export default async function ResearchPage() {
  const data = await getMobbinData();
  return (
    <Suspense>
      <MobbinHome data={data} />
    </Suspense>
  );
}
