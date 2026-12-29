import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CollectionEditor from '@/app/components/collection/CollectionEditor';
import { collectionLink, collectionPreview } from '@/app/lib/share-collection';

export const metadata: Metadata = { title: 'Shared page' };
export const dynamic = 'force-dynamic';

/** A collection's shared page, to see and to write. Only for the signed-in owner (see middleware.ts). */
export default async function CollectionPreview({ params }: { params: Promise<{ slug: string }> }) {
  const page = await collectionPreview((await params).slug);
  if (!page) notFound();
  const link = await collectionLink(page.id);
  return <CollectionEditor page={page} shared={Boolean(link?.on)} />;
}
