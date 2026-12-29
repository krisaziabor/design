import ColophonView from '@/app/components/colophon/ColophonView';


/** /colophon (and /colophon?tab=design-system). */
export default async function ColophonPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  return <ColophonView initialTab={tab === 'design-system' ? 'system' : 'colophon'} />;
}
