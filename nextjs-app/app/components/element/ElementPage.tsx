'use client';

import { saveStackOrder } from '@/app/lib/arrange-stack';
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MotionConfig } from 'motion/react';
import { toast } from '@/app/components/shell/toast';
import AppSidebar, { SidebarButton } from '@/app/components/shell/AppSidebar';
import ItemFiling from '@/app/components/library/ItemFiling';
import { sharedNames } from '@/app/lib/collection-page';
import type { LibraryCollection, LibraryItem, LibraryTypeDef } from '@/app/lib/library-types';
import { copyImageAsPng } from '@/app/lib/copy-image';
import { usePins } from '@/app/lib/use-pins';
import ElementView, { GO_FURTHER_ID, NOTE_INPUT_ID, usePreloadStills, type ElementPosition, type RelatedGroup } from './ElementView';

function isTyping(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return Boolean(t?.closest?.('input, textarea, select, [contenteditable="true"]'));
}

/** /elements/[id]: the same view as the Library's detail, given the whole window. */
export default function ElementPage({
  item,
  prevId,
  nextId,
  neighbors,
  position,
  query,
  isResource,
  related,
  types,
  collections,
  stack,
}: {
  /** Items saved from the same source, this one included (two or more). */
  stack: LibraryItem[] | null;
  item: LibraryItem;
  prevId: string | null;
  nextId: string | null;
  neighbors: LibraryItem[];
  position: ElementPosition | null;
  /** Filters carried from the Library, kept on every link. */
  query: string;
  isResource: boolean;
  related: RelatedGroup[];
  types: LibraryTypeDef[];
  collections: LibraryCollection[];
}) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { pinnedIds, togglePin } = usePins();
  const [extraCollections, setExtraCollections] = useState<LibraryCollection[]>([]);
  const allCollections = [...collections, ...extraCollections.filter((c) => !collections.some((d) => d.id === c.id))];

  const qs = query ? `?${query}` : '';
  const hrefFor = (id: string) => `/elements/${id}${qs}`;
  const backHref = isResource ? '/resources' : `/?${new URLSearchParams([...new URLSearchParams(query), ['preview', item.id]]).toString()}`;

  usePreloadStills(neighbors);

  useEffect(() => {
    if (prevId) router.prefetch(hrefFor(prevId));
    if (nextId) router.prefetch(hrefFor(nextId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prevId, nextId, query]);

  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') {
      if (sidebarOpen) return setSidebarOpen(false);
      if (isTyping(e.target)) return;
      return router.push(backHref);
    }
    if (isTyping(e.target)) return;
    switch (e.key) {
      case 'j':
      case 'ArrowDown':
      case 'ArrowRight':
        if (!nextId) return;
        router.push(hrefFor(nextId));
        break;
      case 'k':
      case 'ArrowUp':
      case 'ArrowLeft':
        if (!prevId) return;
        router.push(hrefFor(prevId));
        break;
      case 'c':
        toast.promise(copyImageAsPng(item), {
          loading: 'Copying image…',
          success: 'Image copied as PNG',
          error: (err: unknown) => (err instanceof Error ? err.message : 'Couldn’t copy image'),
        });
        break;
      case 'C':
        navigator.clipboard.writeText(item.url || window.location.href).then(() => toast(item.url ? 'Source link copied' : 'Link copied'));
        break;
      case 'o':
        if (!item.url) return;
        window.open(item.url, '_blank', 'noopener,noreferrer');
        break;
      case 'n':
        document.getElementById(NOTE_INPUT_ID)?.focus();
        break;
      case 'f':
        document.getElementById(GO_FURTHER_ID)?.click();
        break;
      case '[':
        setSidebarOpen((v) => !v);
        break;
      default:
        return;
    }
    e.preventDefault();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-dvh overflow-hidden bg-off-white text-[14px] leading-[1.4] text-ink">
        <AppSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)}>
          {null}
        </AppSidebar>
        <main className="min-w-0 flex-1">
          <ElementView
            item={item}
            variant="page"
            leading={
              <span className="mr-2 flex min-w-0 items-center gap-1">
                <SidebarButton onClick={() => setSidebarOpen(true)} />
                <Link
                  href={backHref}
                  className="rounded-box px-1.5 py-0.5 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink"
                  title="Back  esc"
                >
                  {isResource ? 'Resources' : 'Library'}
                </Link>
                <span className="text-black/20" aria-hidden>
                  /
                </span>
              </span>
            }
            position={position}
            onPrev={prevId ? () => router.push(hrefFor(prevId)) : null}
            onNext={nextId ? () => router.push(hrefFor(nextId)) : null}
            filing={
              <ItemFiling
                item={item}
                types={types}
                collections={allCollections}
                onCollectionCreated={(c) => setExtraCollections((list) => [...list, c])}
                onSaved={(moved) => {
                  if (moved) toast('Moved to Resources');
                  router.refresh();
                }}
              />
            }
            related={related}
            hrefFor={hrefFor}
            stack={
              stack
                ? {
                    items: stack,
                    onArrange: (ids) => {
                      saveStackOrder(ids).then((ok) => ok && router.refresh());
                    },
                  }
                : null
            }
            labels={{
              type: types.find((t) => t.id === item.typeId)?.name ?? null,
              collections: item.collectionIds.map((id) => allCollections.find((c) => c.id === id)?.name).filter((n): n is string => Boolean(n)),
              // A resource with an address opens there on a shared page, so its notes aren't seen.
              sharedIn: isResource && item.url ? [] : sharedNames(item, allCollections),
            }}
            pin={isResource ? undefined : { pinned: pinnedIds.includes(item.id), toggle: () => togglePin(item.id) }}
            onDeleted={() => {
              router.replace(nextId ? hrefFor(nextId) : prevId ? hrefFor(prevId) : isResource ? '/resources' : '/');
              router.refresh();
            }}
          />
        </main>
      </div>
    </MotionConfig>
  );
}
