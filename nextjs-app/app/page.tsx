'use client';

import React, { useEffect, useState, Suspense, useCallback } from 'react';

import Sidebar from '@/app/components/Sidebar';
import MobileDrawerMenu from '@/app/components/MobileDrawerMenu';

import { createClient } from 'next-sanity';
import { apiVersion, dataset, projectId } from '@/sanity/lib/api';

import ElementThumbnail from '@/app/components/ElementThumbnail';
import ElementDetailPanel from '@/app/components/ElementDetailPanel';
import GridSkeleton from '@/app/components/GridSkeleton';

import Link from 'next/link';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { useUser } from '@clerk/nextjs';

const MAX_PINS = 5;
const clientNoCdn = createClient({
  projectId,
  dataset,
  apiVersion,
  useCdn: false,
  perspective: 'published',
});

function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState(false);
  React.useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);
  return isMobile;
}

function PageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { isSignedIn } = useUser();

  const [elements, setElements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasInitiallyLoaded, setHasInitiallyLoaded] = useState(false);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);

  const [selectedFilter, setSelectedFilter] = useState<{
    type: 'all' | 'category' | 'subcategory' | 'project';
    id?: string;
  }>(() => {
    const category = searchParams.get('category');
    const subcategory = searchParams.get('subcategory');
    const project = searchParams.get('project');

    if (subcategory) {
      return { type: 'subcategory', id: subcategory };
    } else if (category) {
      return { type: 'category', id: category };
    } else if (project) {
      return { type: 'project', id: project };
    } else {
      return { type: 'all' };
    }
  });

  // Keep selectedFilter in sync with URL params

  React.useEffect(() => {
    const category = searchParams.get('category');
    const subcategory = searchParams.get('subcategory');
    const project = searchParams.get('project');

    if (subcategory) {
      setSelectedFilter({ type: 'subcategory', id: subcategory });
    } else if (category) {
      setSelectedFilter({ type: 'category', id: category });
    } else if (project) {
      setSelectedFilter({ type: 'project', id: project });
    } else {
      setSelectedFilter({ type: 'all' });
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    async function fetchElements() {
      setLoading(true);

      const data = await clientNoCdn.fetch(
        '*[_type == "elements" && fileUploaded == true]{_id, eagleId, fileType, fileName, file, url, mainCategory, subCategories, thumbnail, dateAdded, connectedProjects[]->}'
      );

      // Sort by most recent dateAdded to earliest

      const sorted = (data || []).sort((a: any, b: any) => {
        const dateA = new Date(a.dateAdded).getTime();
        const dateB = new Date(b.dateAdded).getTime();
        return dateB - dateA;
      });

      setElements(sorted);

      setLoading(false);
      
      // Mark as initially loaded only if we're showing the main collection (type 'all')
      if (selectedFilter.type === 'all') {
        setHasInitiallyLoaded(true);
      }
    }

    fetchElements();
  }, [selectedFilter.type]);

  useEffect(() => {
    if (!isSignedIn) {
      setPinnedIds([]);
      return;
    }
    fetch('/api/pins')
      .then((res) => res.json())
      .then((data) => setPinnedIds(Array.isArray(data.pinnedIds) ? data.pinnedIds : []))
      .catch(() => setPinnedIds([]));
  }, [isSignedIn]);

  const togglePin = useCallback(
    (elementId: string) => {
      if (!isSignedIn) return;
      const next = pinnedIds.includes(elementId)
        ? pinnedIds.filter((id) => id !== elementId)
        : [...pinnedIds, elementId].slice(0, MAX_PINS);
      setPinnedIds(next);
      fetch('/api/pins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinnedIds: next }),
      }).catch(() => setPinnedIds(pinnedIds));
    },
    [isSignedIn, pinnedIds]
  );

  // Filtering logic

  let filteredElements = elements;

  if (selectedFilter.type === 'category' && selectedFilter.id) {
    filteredElements = elements.filter((el: any) => el.mainCategory?._ref === selectedFilter.id);
  } else if (selectedFilter.type === 'subcategory' && selectedFilter.id) {
    filteredElements = elements.filter(
      (el: any) =>
        Array.isArray(el.subCategories) &&
        el.subCategories.some((sub: any) => sub?._ref === selectedFilter.id)
    );
  } else if (selectedFilter.type === 'project' && selectedFilter.id) {
    filteredElements = elements.filter(
      (el: any) =>
        Array.isArray(el.connectedProjects) &&
        el.connectedProjects.some((proj: any) => (proj?._id || proj?._ref) === selectedFilter.id)
    );
  }

  // Pinned first (in pin order), then rest by dateAdded (Interface Craft: tunable)
  if (selectedFilter.type === 'all' && pinnedIds.length > 0) {
    const pinnedSet = new Set(pinnedIds);
    const pinned = pinnedIds
      .map((id) => filteredElements.find((el: any) => el._id === id))
      .filter(Boolean);
    const rest = filteredElements.filter((el: any) => !pinnedSet.has(el._id));
    rest.sort((a: any, b: any) => new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime());
    filteredElements = [...pinned, ...rest];
  }

  const isMobile = useIsMobile();

  const shouldAnimateThumbnails = selectedFilter.type === 'all' && hasInitiallyLoaded && !loading;

  // Shared timeline so thumbnails reveal in visible batches, not by load order (Interface Craft: tunable)
  const [gridRevealStartTime, setGridRevealStartTime] = useState<number | null>(null);
  useEffect(() => {
    if (!shouldAnimateThumbnails) {
      setGridRevealStartTime(null);
      return;
    }
    if (gridRevealStartTime === null) {
      setGridRevealStartTime(Date.now());
    }
  }, [shouldAnimateThumbnails, gridRevealStartTime]);

  const previewId = searchParams.get('preview');

  const openPreview = useCallback(
    (id: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('preview', id);
      router.push(`${pathname}?${params.toString()}`);
    },
    [pathname, router, searchParams]
  );

  const closePreview = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('preview');
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  }, [pathname, router, searchParams]);

  return (
    <>
    <div className="min-h-screen flex flex-row bg-off-white dark:bg-off-black">
        {/* Main Sidebar (desktop only) */}
        {!isMobile && (
      <div className="sticky top-0 h-screen z-10">
        <Sidebar
          onSelect={setSelectedFilter}
          selected={selectedFilter}
        />
      </div>
        )}
      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center px-4 pt-6 pb-8 overflow-y-auto max-h-screen text-black dark:text-white">
        <div className="w-full max-w-6xl flex flex-col gap-8">
          {/* Home header: title + count enter with ease-out (animations.dev) */}
          <header className="w-full">
            <h1 className="text-xl font-medium tracking-tight text-selected-light dark:text-selected-dark font-[family-name:var(--font-albragrotesk)] animate-page-enter">
              Constellating Library
            </h1>
            {!loading && (
              <p className="mt-1 text-sm text-default-light dark:text-default-dark font-[family-name:var(--font-albragrotesk)] animate-page-enter-delayed">
                {selectedFilter.type === 'all'
                  ? `${filteredElements.length} element${filteredElements.length === 1 ? '' : 's'}`
                  : `${filteredElements.length} in this ${selectedFilter.type}`}
              </p>
            )}
          </header>

          {loading ? (
            <GridSkeleton />
          ) : (
            filteredElements.length === 0 && selectedFilter.type !== 'all' ? (
              <div className="flex flex-col items-center gap-4 py-12 text-center max-w-md">
                <p className="text-sm text-default-light dark:text-default-dark font-[family-name:var(--font-albragrotesk)]">
                  No elements in this {selectedFilter.type}.
                </p>
                <Link
                  href="/"
                  className="text-sm text-selected-light dark:text-selected-dark hover:underline font-[family-name:var(--font-albragrotesk)]"
                >
                  View all
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 items-stretch">
                {filteredElements.map((el: any, index: number) => (
                  <ElementThumbnail
                    key={el._id}
                    element={el}
                    selectedFilter={selectedFilter}
                    shouldAnimate={shouldAnimateThumbnails}
                    animationIndex={index}
                    gridRevealStartTime={gridRevealStartTime}
                    onElementClick={!isMobile ? openPreview : undefined}
                    isPinned={pinnedIds.includes(el._id)}
                    onPinToggle={isSignedIn && selectedFilter.type === 'all' ? togglePin : undefined}
                    canPin={isSignedIn && selectedFilter.type === 'all' && (pinnedIds.includes(el._id) || pinnedIds.length < MAX_PINS)}
                  />
                ))}
              </div>
            )
          )}
        </div>
      </main>
      {/* Element side panel (desktop only): preview in panel, grid stays visible */}
      {!isMobile && previewId && (
        <ElementDetailPanel
          elementId={previewId}
          selectedFilter={selectedFilter}
          onCollapse={closePreview}
          onSelectElement={openPreview}
        />
      )}
    </div>
      {/* Mobile Drawer Menu (mobile only, overlays content) */}
      {isMobile && (
        <MobileDrawerMenu selected={selectedFilter} onSelect={setSelectedFilter} />
      )}
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="text-center text-gray-400 font-[family-name:var(--font-albragrotesk)]">Loading…</div>}>
      <PageContent />
    </Suspense>
  );
}
