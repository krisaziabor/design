'use client';

import React, { useEffect, useMemo, useState, Suspense } from 'react';

import Sidebar from '@/app/components/Sidebar';
import MobileDrawerMenu from '@/app/components/MobileDrawerMenu';

import { createClient } from 'next-sanity';
import { apiVersion, dataset, projectId } from '@/sanity/lib/api';

import ElementThumbnail from '@/app/components/ElementThumbnail';

import { useSearchParams } from 'next/navigation';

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

const SESSION_SHUFFLE_STORAGE_KEY = 'landing-elements-session-shuffle-v1';

type ElementItem = {
  _id: string;
  eagleId?: string;
  fileName?: string;
  fileType?: string;
  dateAdded?: string;
  mainCategory?: { _ref?: string };
  subCategories?: Array<{ _ref?: string }>;
  connectedProjects?: Array<{ _id?: string; _ref?: string }>;
};

type SortMethod = 'sessionRandom' | 'dateAdded' | 'name' | 'fileType';
type SortDirection = 'asc' | 'desc';

function shuffleArray<T>(items: T[]) {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function getComparableName(el: ElementItem) {
  return (el.fileName || el.eagleId || '').toLowerCase();
}

function PageContent() {
  const searchParams = useSearchParams();

  const [elements, setElements] = useState<ElementItem[]>([]);

  const [sessionShuffleOrder, setSessionShuffleOrder] = useState<string[]>([]);

  const [sortMethod, setSortMethod] = useState<SortMethod>('sessionRandom');

  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const [loading, setLoading] = useState(true);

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

      const incomingElements = (data || []) as ElementItem[];
      setElements(incomingElements);

      setLoading(false);
    }

    fetchElements();
  }, []);

  useEffect(() => {
    if (elements.length === 0 || typeof window === 'undefined') return;

    const elementIds = elements.map((el) => el._id);
    const elementIdSet = new Set(elementIds);

    const storedRaw = window.sessionStorage.getItem(SESSION_SHUFFLE_STORAGE_KEY);
    let storedOrder: string[] = [];

    if (storedRaw) {
      try {
        const parsed = JSON.parse(storedRaw);
        if (Array.isArray(parsed)) {
          storedOrder = parsed.filter((id): id is string => typeof id === 'string');
        }
      } catch {
        storedOrder = [];
      }
    }

    const preserved = storedOrder.filter((id) => elementIdSet.has(id));
    const missing = elementIds.filter((id) => !preserved.includes(id));
    const nextOrder = [...preserved, ...shuffleArray(missing)];

    window.sessionStorage.setItem(SESSION_SHUFFLE_STORAGE_KEY, JSON.stringify(nextOrder));
    setSessionShuffleOrder(nextOrder);
  }, [elements]);

  const sortedElements = useMemo(() => {
    if (elements.length === 0) return [];

    if (sortMethod === 'sessionRandom') {
      const shuffleIndex = new Map(sessionShuffleOrder.map((id, index) => [id, index]));
      const fallbackStart = sessionShuffleOrder.length;
      const randomized = [...elements].sort((a, b) => {
        const aIdx = shuffleIndex.get(a._id) ?? fallbackStart;
        const bIdx = shuffleIndex.get(b._id) ?? fallbackStart;
        return aIdx - bIdx;
      });
      return sortDirection === 'desc' ? [...randomized].reverse() : randomized;
    }

    const sorted = [...elements].sort((a, b) => {
      if (sortMethod === 'dateAdded') {
        const aDate = a.dateAdded ? new Date(a.dateAdded).getTime() : 0;
        const bDate = b.dateAdded ? new Date(b.dateAdded).getTime() : 0;
        return aDate - bDate;
      }

      if (sortMethod === 'name') {
        return getComparableName(a).localeCompare(getComparableName(b));
      }

      const aType = (a.fileType || '').toLowerCase();
      const bType = (b.fileType || '').toLowerCase();
      return aType.localeCompare(bType);
    });

    return sortDirection === 'desc' ? sorted.reverse() : sorted;
  }, [elements, sessionShuffleOrder, sortDirection, sortMethod]);

  const filteredElements = useMemo(() => {
    if (selectedFilter.type === 'category' && selectedFilter.id) {
      return sortedElements.filter((el) => el.mainCategory?._ref === selectedFilter.id);
    }

    if (selectedFilter.type === 'subcategory' && selectedFilter.id) {
      return sortedElements.filter(
        (el) =>
          Array.isArray(el.subCategories) &&
          el.subCategories.some((sub) => sub?._ref === selectedFilter.id)
      );
    }

    if (selectedFilter.type === 'project' && selectedFilter.id) {
      return sortedElements.filter(
        (el) =>
          Array.isArray(el.connectedProjects) &&
          el.connectedProjects.some((proj) => (proj?._id || proj?._ref) === selectedFilter.id)
      );
    }

    return sortedElements;
  }, [selectedFilter, sortedElements]);

  function handleShuffleClick() {
    if (elements.length === 0 || typeof window === 'undefined') return;
    const nextOrder = shuffleArray(elements.map((el) => el._id));
    window.sessionStorage.setItem(SESSION_SHUFFLE_STORAGE_KEY, JSON.stringify(nextOrder));
    setSessionShuffleOrder(nextOrder);
    setSortMethod('sessionRandom');
  }

  const isMobile = useIsMobile();

  return (
    <>
    <div className="min-h-screen flex flex-row bg-white dark:bg-black">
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
      <main className="flex-1 flex flex-col items-center px-4 py-8 overflow-y-auto max-h-screen text-black dark:text-white">
        <div className="w-full max-w-6xl flex flex-col gap-8">
          {!loading && (
            <div className="flex flex-wrap items-center gap-2 text-sm font-[family-name:var(--font-albragrotesk)]">
              <label htmlFor="sort-method" className="text-default-light dark:text-default-dark">
                Sort
              </label>
              <select
                id="sort-method"
                value={sortMethod}
                onChange={(e) => setSortMethod(e.target.value as SortMethod)}
                className="border border-gray-300 dark:border-gray-700 rounded px-2 py-1 bg-white dark:bg-black"
              >
                <option value="sessionRandom">Session random</option>
                <option value="dateAdded">Date added</option>
                <option value="name">Name</option>
                <option value="fileType">File type</option>
              </select>
              <button
                type="button"
                onClick={() => setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                className="border border-gray-300 dark:border-gray-700 rounded px-3 py-1 hover:border-black dark:hover:border-white transition-colors"
                aria-label={`Switch to ${sortDirection === 'asc' ? 'descending' : 'ascending'} order`}
              >
                {sortDirection === 'asc' ? 'Asc' : 'Desc'}
              </button>
              <button
                type="button"
                onClick={handleShuffleClick}
                className="border border-gray-300 dark:border-gray-700 rounded px-3 py-1 hover:border-black dark:hover:border-white transition-colors"
              >
                Shuffle
              </button>
            </div>
          )}
          {loading ? (
            <div className="text-center text-gray-400"></div>
          ) : (
            filteredElements.length === 0 && selectedFilter.type !== 'all' ? (
              <div className="text-center text-gray-400 font-[family-name:var(--font-albragrotesk)]">
                No elements found for this {selectedFilter.type}.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 items-stretch">
                {filteredElements.map((el) => (
                  <ElementThumbnail key={el._id} element={el} selectedFilter={selectedFilter} />
                ))}
              </div>
            )
          )}
        </div>
      </main>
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
    <Suspense fallback={<div className="text-center text-gray-400 font-[family-name:var(--font-albragrotesk)]">Loading...</div>}>
      <PageContent />
    </Suspense>
  );
}
