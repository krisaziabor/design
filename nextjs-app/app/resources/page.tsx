import type { Metadata } from 'next';
import Link from 'next/link';
import { getResourceItems } from '@/app/lib/library';
import { RESOURCE_GROUPS, type LibraryItem } from '@/app/lib/library-types';
import { RESOURCE_GROUP_DEFS } from '@/app/lib/dictionary';

export const metadata: Metadata = { title: 'Resources' };
export const revalidate = 60;

function hostOf(url: string | null) {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

function formatDate(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

/** Things you read or use rather than look at: grouped lists, opening the source directly. */
export default async function ResourcesPage() {
  const items = await getResourceItems();
  const groups = RESOURCE_GROUPS.map((g) => ({ name: g, items: items.filter((it) => it.resourceGroup === g) })).filter(
    (g) => g.items.length > 0,
  );

  return (
    <main className="min-h-dvh bg-off-white text-ink text-[14px] leading-[1.5]">
      <div className="mx-auto max-w-[880px] px-4 md:px-6">
        <nav className="flex h-14 items-center justify-between text-muted">
          <Link href="/" className="hover:text-ink transition-colors duration-150 ease-out">
            ← Library
          </Link>
          <Link href="/dictionary" className="hover:text-ink transition-colors duration-150 ease-out">
            Dictionary
          </Link>
        </nav>

        <h1 className="mt-10 font-content">Resources</h1>
        <p className="mt-1 text-muted">Things to read or use, rather than look at. {items.length} links.</p>

        <nav className="mt-6 flex flex-wrap gap-x-4 gap-y-1 text-muted" aria-label="Groups">
          {groups.map((g) => (
            <a key={g.name} href={`#${g.name.toLowerCase()}`} className="hover:text-ink transition-colors duration-150 ease-out">
              {g.name} <span className="tabular-nums text-black/30">{g.items.length}</span>
            </a>
          ))}
        </nav>

        <div className="pb-24">
          {groups.map((g) => (
            <section key={g.name} id={g.name.toLowerCase()} className="mt-12 scroll-mt-6">
              <div className="mb-2 flex items-baseline justify-between gap-4">
                <h2 className="font-content italic text-muted">{g.name}</h2>
                <p className="hidden sm:block text-muted">{RESOURCE_GROUP_DEFS[g.name]}</p>
              </div>
              <ul className="border-t border-hairline">
                {g.items.map((it) => (
                  <Row key={it.id} item={it} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}

function Row({ item }: { item: LibraryItem }) {
  const host = hostOf(item.url);
  const external = Boolean(item.url);
  const href = item.url ?? `/elements/${item.id}`;
  return (
    <li className="border-b border-hairline">
      <a
        href={href}
        target={external ? '_blank' : undefined}
        rel={external ? 'noopener noreferrer' : undefined}
        className="group grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5 transition-colors duration-150 ease-out hover:bg-black/[0.02]"
      >
        <span className="truncate font-content group-hover:text-ink">{item.title}</span>
        <span className="flex items-baseline gap-4 text-muted">
          <span className="hidden sm:inline truncate max-w-[220px]">{host ?? item.fileType.toUpperCase()}</span>
          <span className="w-[72px] text-right tabular-nums">{formatDate(item.dateAdded)}</span>
        </span>
      </a>
    </li>
  );
}
