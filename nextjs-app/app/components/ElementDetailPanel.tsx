'use client';

/* ─────────────────────────────────────────────────────────
 * ELEMENT SIDE PANEL (Interface Craft: tunable, readable)
 *
 *  - Opens on right when user selects an element from the grid.
 *  - Collapse: close panel, clear preview from URL.
 *  - Expand: navigate to full element page (same content, full layout).
 *  - Prev/Next: stay on home, update preview id (panel content only).
 *  - Panel width and transition are named constants below.
 * ───────────────────────────────────────────────────────── */

import React from 'react';
import Link from 'next/link';
import { useElementDetail, type SelectedFilter } from '@/app/components/useElementDetail';
import ElementMedia from '@/app/components/ElementMedia';
import CommentSection from '@/app/components/CommentSection';
import ElementThumbnail from '@/app/components/ElementThumbnail';

const PANEL_WIDTH_PX = 420;
const PANEL_TRANSITION_MS = 200;

interface ElementDetailPanelProps {
  elementId: string;
  selectedFilter: SelectedFilter;
  onCollapse: () => void;
  onSelectElement: (id: string) => void;
  /** Fill the container (sheet / overlay variants) instead of the fixed side-panel width. */
  fill?: boolean;
  /** Type / Collections editor, rendered under the metadata. */
  filing?: React.ReactNode;
}

function buildParamStr(filter: SelectedFilter): string {
  const params: string[] = [];
  if (filter.type === 'category' && filter.id) params.push(`category=${filter.id}`);
  if (filter.type === 'subcategory' && filter.id) params.push(`subcategory=${filter.id}`);
  if (filter.type === 'project' && filter.id) params.push(`project=${filter.id}`);
  return params.length ? `?${params.join('&')}` : '';
}

export default function ElementDetailPanel({
  elementId,
  selectedFilter,
  onCollapse,
  onSelectElement,
  fill = false,
  filing,
}: ElementDetailPanelProps) {
  const {
    element,
    loading,
    filteredElements,
    filteredLoading,
    filterLabel,
    similarElements,
    similarLoading,
    fetchElement,
  } = useElementDetail(elementId, selectedFilter);

  const paramStr = buildParamStr(selectedFilter);
  const fullPageUrl = `/elements/${elementId}${paramStr}`;

  const currentIndex = filteredElements.findIndex((el: any) => el._id === elementId);
  const oneBased = currentIndex >= 0 ? currentIndex + 1 : 0;
  const total = filteredElements.length;
  const prev = currentIndex > 0 ? filteredElements[currentIndex - 1] : null;
  const next = currentIndex >= 0 && currentIndex < filteredElements.length - 1 ? filteredElements[currentIndex + 1] : null;

  return (
    <aside
      className={`flex flex-col h-full bg-off-white dark:bg-off-black flex-shrink-0 overflow-hidden ${fill ? '' : 'border-l border-gray-200 dark:border-gray-800'}`}
      style={{
        width: fill ? '100%' : PANEL_WIDTH_PX,
        transition: `width ${PANEL_TRANSITION_MS}ms ease-out`,
      }}
    >
      {/* Header: Collapse | Expand */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-gray-200 dark:border-gray-800 flex-shrink-0">
        <button
          type="button"
          onClick={onCollapse}
          className="text-sm text-default-light dark:text-default-dark hover:text-selected-light dark:hover:text-selected-dark transition-colors duration-150 ease font-[family-name:var(--font-albragrotesk)]"
        >
          Collapse
        </button>
        <Link
          href={fullPageUrl}
          className="text-sm text-selected-light dark:text-selected-dark hover:underline font-[family-name:var(--font-albragrotesk)]"
        >
          Expand to full page
        </Link>
      </div>

      {/* Body: scrollable */}
      <div className="flex-1 overflow-y-auto px-4 py-4 text-black dark:text-white">
        {loading ? (
          <div className="flex flex-col items-center gap-4 py-12 text-center">
            <div
              className="w-8 h-8 border-2 border-default-light dark:border-default-dark border-t-transparent dark:border-t-transparent rounded-full animate-spin"
              aria-hidden
            />
            <p className="text-sm text-default-light dark:text-default-dark font-[family-name:var(--font-albragrotesk)]">
              Loading…
            </p>
          </div>
        ) : !element ? (
          <div className="flex flex-col items-center gap-4 py-12 text-center">
            <p className="text-sm text-default-light dark:text-default-dark font-[family-name:var(--font-albragrotesk)]">
              Element not found.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4 animate-panel-enter">
            {/* Prev/Next + context */}
            {!filteredLoading && filteredElements.length > 0 && (
              <div className="flex items-center justify-end gap-4 flex-wrap">
                {prev ? (
                  <button
                    type="button"
                    onClick={() => onSelectElement(prev._id)}
                    className="text-sm text-default-light dark:text-default-dark hover:text-selected-light dark:hover:text-selected-dark transition-colors duration-150 ease font-[family-name:var(--font-albragrotesk)]"
                  >
                    Prev
                  </button>
                ) : (
                  <span className="text-sm text-default-light dark:text-default-dark opacity-50 select-none">
                    Prev
                  </span>
                )}
                <span
                  className="text-sm text-default-light dark:text-default-dark font-[family-name:var(--font-albragrotesk)]"
                  aria-live="polite"
                >
                  {filterLabel ? `${filterLabel} · ` : ''}
                  {oneBased} of {total}
                </span>
                {next ? (
                  <button
                    type="button"
                    onClick={() => onSelectElement(next._id)}
                    className="text-sm text-default-light dark:text-default-dark hover:text-selected-light dark:hover:text-selected-dark transition-colors duration-150 ease font-[family-name:var(--font-albragrotesk)]"
                  >
                    Next
                  </button>
                ) : (
                  <span className="text-sm text-default-light dark:text-default-dark opacity-50 select-none">
                    Next
                  </span>
                )}
              </div>
            )}

            {/* Media */}
            <div className="w-full min-w-0">
              <ElementMedia element={element} />
            </div>

            {/* Metadata: link, filename, date */}
            <div className="flex flex-col gap-2">
              {element.url && (
                <a
                  href={element.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-selected-light dark:text-selected-dark hover:underline break-all font-[family-name:var(--font-albragrotesk)]"
                >
                  {element.url} →
                </a>
              )}
              {element.file?.asset?.originalFilename && (
                <p className="text-sm text-default-light dark:text-default-dark truncate font-[family-name:var(--font-albragrotesk)]">
                  {element.file.asset.originalFilename}
                </p>
              )}
              {element.caption && (
                <p className="text-sm text-selected-light dark:text-selected-dark font-[family-name:var(--font-albragrotesk)]">
                  {element.caption}
                </p>
              )}
              {element.dateAdded && (
                <p className="text-sm text-default-light dark:text-default-dark font-[family-name:var(--font-albragrotesk)]">
                  {new Date(element.dateAdded).toLocaleString('en-US', {
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                  })}
                </p>
              )}
            </div>

            {filing}

            {/* Comments */}
            <CommentSection
              comments={Array.isArray(element.comments) ? element.comments : []}
              id="panel-comment-section"
              elementId={element._id}
              onCommentDeleted={fetchElement}
            />

            {/* Similar */}
            <div>
              <p className="section-title mb-2">Similar elements</p>
              {similarLoading ? (
                <p className="text-sm text-default-light dark:text-default-dark">Loading…</p>
              ) : similarElements.length > 0 ? (
                <div className="grid grid-cols-2 gap-2">
                  {similarElements.map((el: any) => (
                    <ElementThumbnail key={el._id} element={el} onElementClick={onSelectElement} />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-default-light dark:text-default-dark font-[family-name:var(--font-albragrotesk)]">
                  No others from this source.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
