'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';

import Sidebar from '@/app/components/Sidebar';

import { clientPublic } from '@/sanity/lib/client-public';
import { createClient } from 'next-sanity';
import { apiVersion, dataset, projectId } from '@/sanity/lib/api';

import { useParams, useRouter, useSearchParams } from 'next/navigation';

import ActionSidebar from '@/app/components/ActionSidebar';

import ElementMedia from '@/app/components/ElementMedia';

import CommentSection from '@/app/components/CommentSection';
import ConnectedProjectsEditor from '@/app/components/ConnectedProjectsEditor';

import ElementThumbnail from '@/app/components/ElementThumbnail';

import cleanUrl from '@/app/components/cleanUrl';

import handleSidebarSelect, { SidebarFilter } from '@/app/components/HandleSidebarSelect';

import MobileDrawerMenu from '@/app/components/MobileDrawerMenu';
import ArenaSimilaritySection from '@/app/components/ArenaSimilaritySection';

// Create a no-CDN client for fresh fetches after mutations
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

export default function ElementPageHandler() {
  const { id } = useParams();

  const router = useRouter();

  const searchParams = useSearchParams();

  const [element, setElement] = useState<any>(null);

  const [loading, setLoading] = useState(true);

  const [similarElements, setSimilarElements] = useState<any[]>([]);

  const [similarLoading, setSimilarLoading] = useState(false);

  // Add hasMounted state to prevent SSR hydration mismatch
  const [hasMounted, setHasMounted] = useState(false);
  useEffect(() => {
    setHasMounted(true);
  }, []);

  // Determine selected filter from URL

  let selectedFilter: { type: 'all' | 'category' | 'subcategory' | 'project'; id?: string } = { type: 'all' };

  const category = searchParams.get('category');
  const subcategory = searchParams.get('subcategory');
  const project = searchParams.get('project');

  if (subcategory) {
    selectedFilter = { type: 'subcategory', id: subcategory };
  } else if (category) {
    selectedFilter = { type: 'category', id: category };
  } else if (project) {
    selectedFilter = { type: 'project', id: project };
  }

  const [filteredElements, setFilteredElements] = useState<any[]>([]);
  const [filteredLoading, setFilteredLoading] = useState(true);
  const [filterLabel, setFilterLabel] = useState<string | null>(null);

  // Fetch human-readable filter name for context (e.g. "Brand systems")
  useEffect(() => {
    if (!selectedFilter.id || selectedFilter.type === 'all') {
      setFilterLabel(null);
      return;
    }
    const type = selectedFilter.type === 'category' ? 'category' : selectedFilter.type === 'subcategory' ? 'subcategory' : 'project';
    clientPublic
      .fetch(`*[_type == "${type}" && _id == $id][0].name`, { id: selectedFilter.id })
      .then((name: string | null) => setFilterLabel(name || null))
      .catch(() => setFilterLabel(null));
  }, [selectedFilter.id, selectedFilter.type]);

  const fetchElement = useCallback(async () => {
    setLoading(true);
    const data = await clientNoCdn.fetch(
      '*[_type == "elements" && _id == $id]{_id, eagleId, fileType, fileName, file{..., asset, "assetOriginalFilename": asset->originalFilename}, url, mainCategory, subCategories, thumbnail, dateAdded, colors, caption, comments[]{_key, _type, text, dateAdded, dateEdited, parentElement}, connectedProjects[]->}[0]',
      { id }
    );
    setElement(data);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    if (id) fetchElement();
  }, [id, fetchElement]);

  // Fetch similar elements by domain

  useEffect(() => {
    async function fetchSimilar() {
      if (!element || !element.url) {
        setSimilarElements([]);

        return;
      }

      setSimilarLoading(true);

      const domain = cleanUrl(element.url);

      // Fetch all elements with a url

      const all = await clientPublic.fetch(
        '*[_type == "elements" && defined(url)]{_id, eagleId, fileType, fileName, file, url, mainCategory, subCategories, thumbnail, dateAdded}'
      );

      // Filter by domain, exclude current element

      const similar = (all || []).filter(
        (el: any) => el._id !== element._id && el.url && cleanUrl(el.url) === domain
      );

      setSimilarElements(similar);

      setSimilarLoading(false);
    }

    fetchSimilar();
  }, [element]);

  // Fetch all elements in the current filter for prev/next navigation
  useEffect(() => {
    async function fetchFiltered() {
      setFilteredLoading(true);
      let query = '*[_type == "elements"]{_id, dateAdded, mainCategory, subCategories, connectedProjects}';
      const all = await clientNoCdn.fetch(query);
      let filtered = all;
      if (selectedFilter.type === 'category' && selectedFilter.id) {
        filtered = all.filter((el: any) => el.mainCategory?._ref === selectedFilter.id);
      } else if (selectedFilter.type === 'subcategory' && selectedFilter.id) {
        filtered = all.filter((el: any) =>
          Array.isArray(el.subCategories) &&
          el.subCategories.some((sub: any) => sub?._ref === selectedFilter.id)
        );
      } else if (selectedFilter.type === 'project' && selectedFilter.id) {
        filtered = all.filter((el: any) =>
          Array.isArray(el.connectedProjects) &&
          el.connectedProjects.some((proj: any) => (proj?._id || proj?._ref) === selectedFilter.id)
        );
      }
      // Sort by dateAdded descending (most recent first)
      filtered = filtered.sort((a: any, b: any) => new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime());
      setFilteredElements(filtered);
      setFilteredLoading(false);
    }
    fetchFiltered();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, subcategory, project]);

  // Handler for sidebar navigation

  function onSidebarSelect(filter: SidebarFilter) {
    handleSidebarSelect(filter, router);
  }

  const isMobile = useIsMobile();

  return (
    <div className="min-h-screen flex flex-row bg-off-white dark:bg-off-black">
      {/* Main Sidebar (desktop only) */}
      {!isMobile && (
        <div className="sticky top-0 h-screen z-10">
          <Sidebar onSelect={onSidebarSelect} selected={selectedFilter} initialView={selectedFilter.type === 'project' ? 'projects' : 'tags'} />
        </div>
      )}
      {/* Action Sidebar (desktop only) */}
      {!isMobile && (
        <div className="sticky top-0 h-screen z-10">
          <ActionSidebar element={element} loading={loading} />
        </div>
      )}
      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center px-4 py-8 overflow-y-auto max-h-screen text-black dark:text-white">
        {/* --- MOBILE LAYOUT --- */}
        {hasMounted && isMobile && (
          <MobileDrawerMenu selected={selectedFilter} onSelect={onSidebarSelect} />
        )}
        {isMobile ? (
          <div className="w-full max-w-2xl mx-auto flex flex-col gap-6">
            {/* 1. Prev/Next Navigation + context */}
            {!filteredLoading && filteredElements.length > 0 && element && (
              <div className="flex w-full justify-end items-center gap-6 mb-2 pt-2 pb-2">
                {(() => {
                  const currentIndex = filteredElements.findIndex((el) => el._id === id);
                  const oneBased = currentIndex + 1;
                  const total = filteredElements.length;
                  const prev = currentIndex > 0 ? filteredElements[currentIndex - 1] : null;
                  const next = currentIndex < filteredElements.length - 1 ? filteredElements[currentIndex + 1] : null;
                  const params = [];
                  if (selectedFilter.type === 'category' && selectedFilter.id) params.push(`category=${selectedFilter.id}`);
                  if (selectedFilter.type === 'subcategory' && selectedFilter.id) params.push(`subcategory=${selectedFilter.id}`);
                  if (selectedFilter.type === 'project' && selectedFilter.id) params.push(`project=${selectedFilter.id}`);
                  const paramStr = params.length ? `?${params.join('&')}` : '';
                  return (
                    <>
                      {prev ? (
                        <Link href={`/elements/${prev._id}${paramStr}`} className="text-sm text-default-light dark:text-default-dark hover:text-selected-light dark:hover:text-selected-dark cursor-pointer select-none transition-colors duration-150 ease">Prev</Link>
                      ) : (
                        <span className="text-sm text-default-light dark:text-default-dark opacity-50 cursor-not-allowed select-none">Prev</span>
                      )}
                      <span className="text-sm text-default-light dark:text-default-dark font-[family-name:var(--font-albragrotesk)]" aria-live="polite">
                        {filterLabel ? `${filterLabel} · ` : ''}{oneBased} of {total}
                      </span>
                      {next ? (
                        <Link href={`/elements/${next._id}${paramStr}`} className="text-sm text-default-light dark:text-default-dark hover:text-selected-light dark:hover:text-selected-dark cursor-pointer select-none transition-colors duration-150 ease">Next</Link>
                      ) : (
                        <span className="text-sm text-default-light dark:text-default-dark opacity-50 cursor-not-allowed select-none">Next</span>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
            {/* 2. Element Display */}
            {loading ? (
              <div className="w-full flex flex-col items-center gap-4">
                <div
                  className="w-full max-w-2xl aspect-video min-h-[40vh] rounded bg-gray-100 dark:bg-gray-800 animate-pulse"
                  aria-hidden
                />
                <div className="flex flex-col items-center gap-4 py-8 text-center">
                  <div className="w-8 h-8 border-2 border-default-light dark:border-default-dark border-t-transparent dark:border-t-transparent rounded-full animate-spin" aria-hidden />
                  <p className="text-sm text-default-light dark:text-default-dark font-[family-name:var(--font-albragrotesk)]">Loading…</p>
                </div>
              </div>
            ) : element ? (
              <div className="w-full flex flex-col items-center text-black dark:text-white animate-content-enter">
                <ElementMedia element={element} />
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4 py-12 text-center">
                <p className="text-sm text-default-light dark:text-default-dark font-[family-name:var(--font-albragrotesk)]">This element could not be found.</p>
                <Link href="/" className="text-sm text-selected-light dark:text-selected-dark hover:underline font-[family-name:var(--font-albragrotesk)]">Back to library</Link>
              </div>
            )}
            {/* 3. Link, Time */}
            {element && (
              <div className="w-full flex flex-col gap-2 mt-2">
                {/* Link */}
                {element.url && (
                  <a
                    href={element.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-black dark:text-white hover:underline-none focus:underline-none text-sm break-all pl-0 font-[family-name:var(--font-albragrotesk)]"
                  >
                    <span>{element.url}</span>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 20 20"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      className="text-black dark:text-white"
                    >
                      <path
                        d="M5 10H15M15 10L11 6M15 10L11 14"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </a>
                )}
                {/* File name */}
                {element.file?.asset?.originalFilename && (
                  <div className="text-sm text-black dark:text-white truncate pl-0 font-[family-name:var(--font-albragrotesk)]">
                    {element.file.asset.originalFilename}
                  </div>
                )}
                {/* Caption (optional, e.g. for videos) */}
                {element.caption && (
                  <div className="text-sm text-selected-light dark:text-selected-dark font-[family-name:var(--font-albragrotesk)]">
                    {element.caption}
                  </div>
                )}
                {/* Time */}
                {element.dateAdded && (
                  <div className="text-sm text-default-light dark:text-default-dark font-[family-name:var(--font-albragrotesk)]">
                    {new Date(element.dateAdded).toLocaleString('en-US', {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                      hour12: true,
                    })}
                  </div>
                )}
              </div>
            )}
            {/* 4. Connected Projects (with update button; same as desktop ActionSidebar) */}
            {element && (
              <div className="w-full flex flex-col gap-2 mt-2">
                <ArenaSimilaritySection element={element} />
              </div>
            )}

            {/* 4. Connected Projects (with update button; same as desktop ActionSidebar) */}
            {element && (
              <div className="w-full flex flex-col gap-2 mt-2">
                <ConnectedProjectsEditor element={element} onUpdated={fetchElement} />
              </div>
            )}
            {/* 5. Comments (with add new comment button) */}
            {element && (
              <div className="w-full flex flex-col gap-2">
                <CommentSection
                  comments={Array.isArray(element.comments) ? element.comments : []}
                  id="comment-section"
                  elementId={element._id}
                  onCommentDeleted={fetchElement}
                />
              </div>
            )}
            {/* 6. Similar Elements */}
            {element && (
              <div className="w-full flex flex-col gap-2 mt-2">
                <div className="section-title mb-2">Similar elements</div>
                {similarLoading ? (
                  <div className="text-default-light dark:text-default-dark text-sm font-[family-name:var(--font-albragrotesk)]">Loading…</div>
                ) : similarElements.length > 0 ? (
                  <div className="grid grid-cols-2 gap-4">
                    {similarElements.map((el) => (
                      <ElementThumbnail key={el._id} element={el} />
                    ))}
                  </div>
                ) : (
                  <div className="text-default-light dark:text-default-dark text-sm font-[family-name:var(--font-albragrotesk)]">No others from this source.</div>
                )}
              </div>
            )}
            {/* 7. Move to Top Button */}
            <button
              className="mt-6 mb-2 text-xs text-blue-600 dark:text-blue-400 underline self-center"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            >
              Move to top
            </button>
          </div>
        ) : (
        // --- DESKTOP LAYOUT (unchanged) ---
        <>
          {/* Prev/Next Navigation + context */}
          {!filteredLoading && filteredElements.length > 0 && element && (
            <div className="w-full max-w-4xl flex justify-end items-center gap-6 mb-4">
              {(() => {
                const currentIndex = filteredElements.findIndex((el) => el._id === id);
                const oneBased = currentIndex + 1;
                const total = filteredElements.length;
                const prev = currentIndex > 0 ? filteredElements[currentIndex - 1] : null;
                const next = currentIndex < filteredElements.length - 1 ? filteredElements[currentIndex + 1] : null;
                const params = [];
                if (selectedFilter.type === 'category' && selectedFilter.id) params.push(`category=${selectedFilter.id}`);
                if (selectedFilter.type === 'subcategory' && selectedFilter.id) params.push(`subcategory=${selectedFilter.id}`);
                if (selectedFilter.type === 'project' && selectedFilter.id) params.push(`project=${selectedFilter.id}`);
                const paramStr = params.length ? `?${params.join('&')}` : '';
                return (
                  <>
                    {prev ? (
                      <Link href={`/elements/${prev._id}${paramStr}`} className="text-sm text-default-light dark:text-default-dark hover:text-selected-light dark:hover:text-selected-dark cursor-pointer select-none transition-colors duration-150 ease">Prev</Link>
                    ) : (
                      <span className="text-sm text-default-light dark:text-default-dark opacity-50 cursor-not-allowed select-none">Prev</span>
                    )}
                    <span className="text-sm text-default-light dark:text-default-dark font-[family-name:var(--font-albragrotesk)]" aria-live="polite">
                      {filterLabel ? `${filterLabel} · ` : ''}{oneBased} of {total}
                    </span>
                    {next ? (
                      <Link href={`/elements/${next._id}${paramStr}`} className="text-sm text-default-light dark:text-default-dark hover:text-selected-light dark:hover:text-selected-dark cursor-pointer select-none transition-colors duration-150 ease">Next</Link>
                    ) : (
                      <span className="text-sm text-default-light dark:text-default-dark opacity-50 cursor-not-allowed select-none">Next</span>
                    )}
                  </>
                );
              })()}
            </div>
          )}
          {loading ? (
            <div className="w-full flex flex-col items-center gap-4">
              <div
                className="w-full max-w-4xl aspect-video min-h-[40vh] rounded bg-gray-100 dark:bg-gray-800 animate-pulse"
                aria-hidden
              />
              <div className="flex flex-col items-center gap-4 py-8 text-center">
                <div className="w-8 h-8 border-2 border-default-light dark:border-default-dark border-t-transparent dark:border-t-transparent rounded-full animate-spin" aria-hidden />
                <p className="text-sm text-default-light dark:text-default-dark font-[family-name:var(--font-albragrotesk)]">Loading…</p>
              </div>
            </div>
          ) : element ? (
            <div className="w-full max-w-4xl flex flex-col items-center text-black dark:text-white animate-content-enter">
              <ElementMedia element={element} />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4 py-12 text-center">
              <p className="text-sm text-default-light dark:text-default-dark font-[family-name:var(--font-albragrotesk)]">This element could not be found.</p>
              <Link href="/" className="text-sm text-selected-light dark:text-selected-dark hover:underline font-[family-name:var(--font-albragrotesk)]">Back to library</Link>
            </div>
          )}
          {/* Comment Section */}
          {element && (
            <CommentSection
              comments={Array.isArray(element.comments) ? element.comments : []}
              id="comment-section"
              elementId={element._id}
              onCommentDeleted={fetchElement}
            />
          )}
          {/* Similar Elements Section */}
          {element && (
            <div className="w-full max-w-4xl mx-auto mt-8">
              <div className="section-title mb-2">Similar elements</div>
              {similarLoading ? (
                <div className="text-default-light dark:text-default-dark text-sm font-[family-name:var(--font-albragrotesk)]">Loading…</div>
              ) : similarElements.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {similarElements.map((el) => (
                    <ElementThumbnail key={el._id} element={el} />
                  ))}
                </div>
              ) : (
                <div className="text-default-light dark:text-default-dark text-sm font-[family-name:var(--font-albragrotesk)]">
                  No others from this source.
                </div>
              )}
            </div>
          )}
        </>
        )}
      </main>
    </div>
  );
}
