import { notFound } from 'next/navigation';
import CollectionArranger from '@/app/components/collection/CollectionArranger';
import { collectionPreview } from '@/app/lib/share-collection';

export const dynamic = 'force-dynamic';

/** A collection's designs and resources, to put in order. Only for the signed-in owner (see middleware.ts). */
export default async function ArrangeCollection({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string }> }) {
  const page = await collectionPreview((await params).slug);
  if (!page) notFound();
  const slug = encodeURIComponent(page.slug);
  return <CollectionArranger page={page} back={(await searchParams).from === 'page' ? `/collections/${slug}?open=1` : `/?collection=${slug}`} />;
}
