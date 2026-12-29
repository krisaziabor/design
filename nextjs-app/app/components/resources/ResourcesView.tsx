'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LayoutGroup, motion } from 'motion/react';
import AppShell from '@/app/components/shell/AppShell';
import PillOutline from '@/app/components/shell/PillOutline';
import ListSearch, { matchesQuery } from '@/app/components/shell/ListSearch';
import { SidebarItem, SidebarSection } from '@/app/components/shell/AppSidebar';
import ResourceFiling from './ResourceFiling';
import AddTray, { type AddTrayHandle } from '@/app/components/library/AddTray';
import type { LibraryCollection, LibraryItem, LibraryTypeDef } from '@/app/lib/library-types';
import { looksLikeUrl } from '@/app/lib/ingest/client-media';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

export type ResourceGroup = { name: string; definition: string | null; items: LibraryItem[] };

const slug = (name: string) => name.toLowerCase();

function isTyping(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return Boolean(t?.closest?.('input, textarea, select, [contenteditable="true"]'));
}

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

/** Height of the sticky header plus the sticky group pills, so a group lands just below them. */
const STICKY_OFFSET = 56 + 48;

/**
 * Things you read or use rather than look at. The group pills stay pinned under the top
 * bar and follow your scroll; clicking one glides to that group from anywhere on the page.
 */
export default function ResourcesView({
  groups,
  total,
  types,
  collections,
  existingUrls,
}: {
  groups: ResourceGroup[];
  total: number;
  types: LibraryTypeDef[];
  collections: LibraryCollection[];
  existingUrls: string[];
}) {
  const router = useRouter();
  const addRef = useRef<AddTrayHandle>(null);
  const [extraCollections, setExtraCollections] = useState<LibraryCollection[]>([]);
  const allCollections = useMemo(() => [...collections, ...extraCollections.filter((c) => !collections.some((d) => d.id === c.id))], [collections, extraCollections]);
  const created = useCallback((c: LibraryCollection) => setExtraCollections((list) => [...list, c]), []);
  const urls = useMemo(() => new Set(existingUrls), [existingUrls]);
  const [active, setActive] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  /** The groups with only what matches the search (and no empty groups). */
  const shown = useMemo(() => {
    if (!query.trim()) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter((it) => matchesQuery(query, [it.title, it.url, hostOf(it.url), it.caption, it.claudeNote, g.name, ...it.links, ...it.noteText])),
      }))
      .filter((g) => g.items.length);
  }, [groups, query]);
  const shownCount = useMemo(() => shown.reduce((n, g) => n + g.items.length, 0), [shown]);

  const goTo = useCallback((name: string) => {
    const el = document.getElementById(slug(name));
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - STICKY_OFFSET + 1, behavior: reduce ? 'auto' : 'smooth' });
    history.replaceState(null, '', `#${slug(name)}`);
  }, []);

  // The current group is the last one whose heading has passed under the pills.
  useEffect(() => {
    const onScroll = () => {
      let current: string | null = shown[0]?.name ?? null;
      for (const g of shown) {
        const el = document.getElementById(slug(g.name));
        if (el && el.getBoundingClientRect().top - STICKY_OFFSET <= 8) current = g.name;
      }
      // At the very bottom, the last group wins even if its heading can't reach the top.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) current = shown.at(-1)?.name ?? current;
      setActive(current);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [shown]);

  // Arriving with a #group in the URL.
  useEffect(() => {
    const hash = decodeURIComponent(window.location.hash.slice(1));
    const g = groups.find((x) => slug(x.name) === hash);
    if (g) requestAnimationFrame(() => goTo(g.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // `a` opens Add; pasting a link anywhere adds it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (e.key === 'a') {
        e.preventDefault();
        addRef.current?.open();
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping(e.target) || !e.clipboardData) return;
      const found = e.clipboardData.getData('text/plain').trim().split(/\s+/).filter(looksLikeUrl);
      if (found.length && found.length <= 20) {
        e.preventDefault();
        found.forEach((u) => addRef.current?.addUrl(u));
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('paste', onPaste);
    };
  }, []);

  return (
    <AppShell
      title={<span className="text-ink">Resources</span>}
      actions={
        <button
          type="button"
          onClick={() => addRef.current?.open()}
          className="h-7 rounded-box border border-black/[0.08] px-2 text-muted transition-colors duration-150 ease-out hover:border-black/[0.16] hover:text-ink"
          title="Add a resource  a"
        >
          Add
        </button>
      }
      sidebar={
        <SidebarSection title="Groups">
          {shown.map((g) => (
            <SidebarItem key={g.name} label={g.name} count={g.items.length} active={active === g.name} onClick={() => goTo(g.name)} />
          ))}
        </SidebarSection>
      }
    >
      <div className="sticky top-14 z-10 bg-off-white/90 backdrop-blur-md">
        <div className="mx-auto max-w-[880px] px-4 pb-3 pt-1 md:px-6">
          <ListSearch value={query} onChange={setQuery} placeholder="Search resources" className="mb-2.5 w-full" />
          <LayoutGroup>
            <div className="flex items-center gap-3">
              <nav
                className="no-scrollbar relative flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)]"
                aria-label="Groups"
              >
                <PillOutline active={active} />
                {shown.map((g) => (
                  <GroupPill key={g.name} label={g.name} count={g.items.length} active={active === g.name} onClick={() => goTo(g.name)} />
                ))}
              </nav>
              <span className="hidden shrink-0 tabular-nums text-black/30 sm:inline">
                {query.trim() ? `${shownCount} of ${total}` : `${total} links`}
              </span>
            </div>
          </LayoutGroup>
        </div>
      </div>

      <div className="mx-auto max-w-[880px] px-4 pb-[40vh] text-[14px] leading-[1.5] md:px-6">
        {shown.length === 0 && <p className="mt-8 text-muted">Nothing here for “{query.trim()}”.</p>}
        {shown.map((g, i) => (
          <section key={g.name} id={slug(g.name)} className={i === 0 ? 'mt-4' : 'mt-12'}>
            <div className="mb-2 flex items-baseline justify-between gap-4">
              <h2 className="font-content italic text-muted">{g.name}</h2>
              {g.definition && <p className="hidden text-muted sm:block">{g.definition}</p>}
            </div>
            <ul className="border-t border-hairline">
              {g.items.map((it) => (
                <Row key={it.id} item={it} collections={allCollections} onCollectionCreated={created} />
              ))}
            </ul>
          </section>
        ))}
      </div>

      <AddTray
        ref={addRef}
        context="resources"
        types={types}
        collections={allCollections}
        existingUrls={urls}
        onCollectionCreated={created}
        onSaved={() => router.refresh()}
      />
    </AppShell>
  );
}

function GroupPill({ label, count, active, onClick }: { label: string; count: number; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      data-active={active ? 'true' : undefined}
      className={`relative h-7 shrink-0 whitespace-nowrap rounded-box border px-2.5 transition-colors duration-150 ease-out ${
        active ? 'border-transparent text-ink' : 'border-black/[0.08] bg-black/[0.012] text-muted hover:border-black/[0.16] hover:text-ink'
      }`}
    >
      <span className="relative">
        {label}
        <span className="ml-1.5 tabular-nums text-black/30">{count}</span>
      </span>
    </button>
  );
}

function Row({ item, collections, onCollectionCreated }: { item: LibraryItem; collections: LibraryCollection[]; onCollectionCreated: (c: LibraryCollection) => void }) {
  const host = hostOf(item.url);
  const external = Boolean(item.url);
  const href = item.url ?? `/elements/${item.id}`;
  return (
    <li className="group/row flex items-center gap-2 border-b border-hairline transition-colors duration-150 ease-out hover:bg-black/[0.02]">
      <a
        href={href}
        target={external ? '_blank' : undefined}
        rel={external ? 'noopener noreferrer' : undefined}
        className="group grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5"
      >
        <span className="truncate font-content group-hover:text-ink">{item.title}</span>
        <span className="flex items-baseline gap-4 text-muted">
          <span className="hidden max-w-[220px] truncate sm:inline">{host ?? item.fileType.toUpperCase()}</span>
          <span className="hidden w-[72px] text-right tabular-nums sm:inline">{formatDate(item.dateAdded)}</span>
        </span>
      </a>
      <ResourceFiling item={item} collections={collections} onCollectionCreated={onCollectionCreated} />
    </li>
  );
}
