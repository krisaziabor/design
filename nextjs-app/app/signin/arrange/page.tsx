import type { Metadata } from 'next';
import { getSigninDesigns } from '@/app/lib/signin-designs';
import { toColumns } from '../wall-layout';
import { Arranger } from './Arranger';

export const metadata: Metadata = { title: 'Arrange the sign-in page' };
export const dynamic = 'force-dynamic';

/** The sign-in page as visitors see it, with designs you can move. Only for the signed-in owner (see middleware.ts). */
export default async function ArrangePage() {
  return <Arranger initial={toColumns(await getSigninDesigns({ fresh: true }))} />;
}
