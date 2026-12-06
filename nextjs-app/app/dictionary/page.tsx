import type { Metadata } from 'next';
import Link from 'next/link';
import { getLibraryData } from '@/app/lib/library';
import Dictionary from '@/app/components/library/Dictionary';

export const metadata: Metadata = { title: 'Dictionary' };
export const revalidate = 60;

export default async function DictionaryPage() {
  const { types, collections } = await getLibraryData();
  return (
    <main className="min-h-dvh bg-off-white text-ink text-[14px] leading-[1.5]">
      <div className="mx-auto max-w-[1100px] px-4 md:px-6">
        <nav className="flex h-14 items-center justify-between text-muted">
          <Link href="/" className="hover:text-ink transition-colors duration-150 ease-out">
            ← Library
          </Link>
          <Link href="/resources" className="hover:text-ink transition-colors duration-150 ease-out">
            Resources
          </Link>
        </nav>
        <h1 className="mt-10 font-content text-[14px]">Dictionary</h1>
        <div className="mt-4 pb-24">
          <Dictionary types={types} collections={collections} />
        </div>
      </div>
    </main>
  );
}
