import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CollectionEditor from '@/app/components/collection/CollectionEditor';
import { getSigninDesigns, visitorWall } from '@/app/lib/signin-designs';
import { collectionLink, collectionPreview } from '@/app/lib/share-collection';

export const metadata: Metadata = { title: 'Shared page' };
export const dynamic = 'force-dynamic';

/** A collection's shared page, to see and to write. Only for the signed-in owner (see middleware.ts). */
export default async function CollectionPreview({ params }: { params: Promise<{ slug: string }> }) {
  const page = await collectionPreview((await params).slug);
  if (!page) notFound();
  const [link, designs] = await Promise.all([collectionLink(page.id), getSigninDesigns()]);
  return <CollectionEditor page={page} wall={visitorWall(designs)} shared={Boolean(link?.on)} />;
}
