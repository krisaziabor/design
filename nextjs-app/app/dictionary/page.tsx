import type { Metadata } from 'next';
import AppShell from '@/app/components/shell/AppShell';
import { getLibraryData } from '@/app/lib/library';
import Dictionary from '@/app/components/library/Dictionary';

export const metadata: Metadata = { title: 'Dictionary' };
export const revalidate = 60;

export default async function DictionaryPage() {
  const { types, collections } = await getLibraryData();
  return (
    <AppShell title="Dictionary">
      <div className="mx-auto max-w-[1100px] px-4 pb-24 pt-4 text-[14px] leading-[1.5] md:px-6">
        <Dictionary types={types} collections={collections} />
      </div>
    </AppShell>
  );
}
