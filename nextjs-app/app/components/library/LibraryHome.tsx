'use client';

import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion, LayoutGroup, MotionConfig } from 'motion/react';
import type { ItemKind, LibraryData, LibraryItem } from '@/app/lib/library-types';
import { KIND_LABELS } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import ElementDetailPanel from '@/app/components/ElementDetailPanel';
import LibrarySidebar from './LibrarySidebar';
import LibraryTile from './LibraryTile';
import MasonryGrid from './MasonryGrid';

const MAX_PINS = 5;
const KIND_ORDER: ItemKind[] = ['image', 'video', 'link', 'gif', 'pdf'];

type Filters = {
  category: string | null;
  subcategory: string | null;
  project: string | null;
  kind: ItemKind | null;
};

function readFilters(params: URLSearchParams): Filters {
  return {
    category: params.get('category'),
    subcategory: params.get('subcategory'),
    project: params.get('project'),
    kind: (params.get('kind') as ItemKind | null) || null,
  };
}

function isTypingTarget(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

export default function LibraryHome({ data }: { data: LibraryData }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const filters = useMemo(() => readFilters(new URLSearchParams(searchParams.toString())), [searchParams]);
  const previewId = searchParams.get('preview');

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);

  // ── URL-backed filter state ───────────────────────────────
  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v) params.set(k, v);
        else params.delete(k);
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const selectCategory = (id: string | null) => setParams({ category: id, subcategory: null, project: null });
  const selectSubcategory = (id: string | null) => setParams({ subcategory: id });
  const selectProject = (id: string | null) => setParams({ project: id, category: null, subcategory: null });
  const selectKind = (k: ItemKind | null) => setParams({ kind: k });
  const openPreview = useCallback((id: string) => setParams({ preview: id }), [setParams]);
  const closePreview = useCallback(() => setParams({ preview: null }), [setParams]);

  // ── Pins ─────────────────────────────────────────────────
  useEffect(() => {
    fetch('/api/pins')
      .then((r) => r.json())
      .then((d) => setPinnedIds(Array.isArray(d.pinnedIds) ? d.pinnedIds : []))
      .catch(() => {});
  }, []);

  const togglePin = useCallback(
    (id: string) => {
      const next = pinnedIds.includes(id) ? pinnedIds.filter((x) => x !== id) : [...pinnedIds, id].slice(0, MAX_PINS);
      const prev = pinnedIds;
      setPinnedIds(next);
      fetch('/api/pins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinnedIds: next }),
      }).catch(() => setPinnedIds(prev));
    },
    [pinnedIds],
  );

  // ── Lookups + search index ───────────────────────────────
  const names = useMemo(() => {
    const m = new Map<string, string>();
    data.categories.forEach((c) => m.set(c.id, c.name));
    data.subcategories.forEach((s) => m.set(s.id, s.name));
    data.projects.forEach((p) => m.set(p.id, p.name));
    return m;
  }, [data]);

  const haystacks = useMemo(() => {
    const m = new Map<string, string>();
    for (const it of data.items) {
      const parts = [
        it.title,
        it.url ?? '',
        it.fileType,
        KIND_LABELS[it.kind],
        it.categoryId ? names.get(it.categoryId) ?? '' : '',
        ...it.subIds.map((id) => names.get(id) ?? ''),
        ...it.projectIds.map((id) => names.get(id) ?? ''),
      ];
      m.set(it.id, parts.join(' ').toLowerCase());
    }
    return m;
  }, [data.items, names]);

  // ── Filtering ────────────────────────────────────────────
  const baseItems = useMemo(() => {
    return data.items.filter((it) => {
      if (filters.category && it.categoryId !== filters.category) return false;
      if (filters.subcategory && !it.subIds.includes(filters.subcategory)) return false;
      if (filters.project && !it.projectIds.includes(filters.project)) return false;
      return true;
    });
  }, [data.items, filters.category, filters.subcategory, filters.project]);

  const kindCounts = useMemo(() => {
    const counts = new Map<ItemKind, number>();
    baseItems.forEach((it) => counts.set(it.kind, (counts.get(it.kind) ?? 0) + 1));
    return counts;
  }, [baseItems]);

  const visibleItems = useMemo(() => {
    const terms = deferredQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let list = baseItems.filter((it) => {
      if (filters.kind && it.kind !== filters.kind) return false;
      if (terms.length) {
        const hay = haystacks.get(it.id) ?? '';
        return terms.every((t) => hay.includes(t));
      }
      return true;
    });
    const unfiltered = !filters.category && !filters.subcategory && !filters.project && !filters.kind && !terms.length;
    if (unfiltered && pinnedIds.length) {
      const pinned = pinnedIds.map((id) => list.find((it) => it.id === id)).filter(Boolean) as LibraryItem[];
      const set = new Set(pinnedIds);
      list = [...pinned, ...list.filter((it) => !set.has(it.id))];
    }
    return list;
  }, [baseItems, deferredQuery, filters, haystacks, pinnedIds]);

  const activeSubcategories = useMemo(
    () => (filters.category ? data.subcategories.filter((s) => s.parentId === filters.category && s.count > 0) : []),
    [data.subcategories, filters.category],
  );

  const activeCategory = data.categories.find((c) => c.id === filters.category) ?? null;
  const activeProject = data.projects.find((p) => p.id === filters.project) ?? null;

  // ── Keyboard: [ sidebar, / search, Esc back out ──────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (document.activeElement === searchRef.current) {
          if (query) setQuery('');
          else searchRef.current?.blur();
          return;
        }
        if (sidebarOpen) return setSidebarOpen(false);
        if (previewId) return closePreview();
        return;
      }
      if (isTypingTarget(e.target)) return;
      if (e.key === '[') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      } else if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closePreview, previewId, query, sidebarOpen]);

  const selectedFilterForPanel = filters.subcategory
    ? ({ type: 'subcategory', id: filters.subcategory } as const)
    : filters.category
      ? ({ type: 'category', id: filters.category } as const)
      : filters.project
        ? ({ type: 'project', id: filters.project } as const)
        : ({ type: 'all' } as const);

  const filterKey = `${filters.category}|${filters.subcategory}|${filters.project}|${filters.kind}`;

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex h-dvh overflow-hidden bg-off-white text-ink text-[14px] leading-[1.4]">
      <LibrarySidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        data={data}
        filters={filters}
        onSelectCategory={(id) => {
          selectCategory(id);
          setSidebarOpen(false);
        }}
        onSelectProject={(id) => {
          selectProject(id);
          setSidebarOpen(false);
        }}
      />

      <main className="flex-1 min-w-0 overflow-y-auto overscroll-contain" id="library-scroll">
        {/* Top bar */}
        <div className="sticky top-0 z-20 bg-off-white/90 backdrop-blur-md">
          <div className="flex items-center gap-3 px-4 md:px-6 h-14">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="-ml-1.5 p-1.5 rounded-md text-muted hover:text-ink hover:bg-off-white-dark transition-colors duration-150 ease-out"
              aria-label="Open sidebar"
              title="Sidebar  ["
            >
              <SidebarIcon />
            </button>
            <label className="flex-1 min-w-0 flex items-center gap-2">
              <span className="sr-only">Search</span>
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search"
                spellCheck={false}
                autoComplete="off"
                className="w-full max-w-md bg-transparent placeholder:text-muted focus:outline-none"
              />
            </label>
            <span className="hidden sm:block text-muted tabular-nums whitespace-nowrap">
              {visibleItems.length.toLocaleString()}
            </span>
          </div>

          {/* Filters */}
          <LayoutGroup>
            <div className="px-4 md:px-6 pb-3 flex flex-col gap-2">
              <ChipRow>
                <Chip label="All" count={data.items.length} active={!filters.category && !filters.project} onClick={() => selectCategory(null)} group="cat" />
                {activeProject && <Chip label={activeProject.name} count={activeProject.count} active onClick={() => selectProject(null)} group="cat" dismissible />}
                {data.categories
                  .filter((c) => c.count > 0)
                  .map((c) => (
                    <Chip
                      key={c.id}
                      label={c.name}
                      count={c.count}
                      title={c.description ?? undefined}
                      active={filters.category === c.id}
                      onClick={() => selectCategory(filters.category === c.id ? null : c.id)}
                      group="cat"
                    />
                  ))}
              </ChipRow>
              <ChipRow>
                {KIND_ORDER.filter((k) => kindCounts.get(k)).map((k) => (
                  <Chip
                    key={k}
                    label={KIND_LABELS[k]}
                    count={kindCounts.get(k) ?? 0}
                    active={filters.kind === k}
                    onClick={() => selectKind(filters.kind === k ? null : k)}
                    group="kind"
                    small
                  />
                ))}
                {activeSubcategories.length > 0 && <span className="mx-1 h-3 w-px bg-hairline shrink-0" aria-hidden />}
                {activeSubcategories.map((s) => (
                  <Chip
                    key={s.id}
                    label={s.name}
                    count={s.count}
                    active={filters.subcategory === s.id}
                    onClick={() => selectSubcategory(filters.subcategory === s.id ? null : s.id)}
                    group="sub"
                    small
                  />
                ))}
              </ChipRow>
              {activeCategory?.description && (
                <p className="text-muted italic max-w-2xl pt-1">{activeCategory.description}</p>
              )}
            </div>
          </LayoutGroup>
        </div>

        {/* Grid */}
        <div className="px-4 md:px-6 pt-2 pb-16">
          {visibleItems.length === 0 ? (
            <div className="py-24 text-center text-muted">
              Nothing here{query ? <> for “{query}”</> : null}.
            </div>
          ) : (
            <motion.div
              key={filterKey}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            >
              <MasonryGrid
                items={visibleItems}
                renderItem={(it, i) => (
                  <LibraryTile
                    item={it}
                    index={i}
                    selected={previewId === it.id}
                    pinned={pinnedIds.includes(it.id)}
                    canPin={pinnedIds.includes(it.id) || pinnedIds.length < MAX_PINS}
                    onOpen={openPreview}
                    onTogglePin={togglePin}
                  />
                )}
              />
            </motion.div>
          )}
        </div>
      </main>

      <AnimatePresence initial={false}>
        {previewId && (
          <motion.div
            key="panel"
            className="hidden md:flex h-full"
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 12 }}
            transition={{ duration: DURATION.standard, ease: EASE_OUT }}
          >
            <ElementDetailPanel
              elementId={previewId}
              selectedFilter={selectedFilterForPanel}
              onCollapse={closePreview}
              onSelectElement={openPreview}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}

// ── Chips ───────────────────────────────────────────────────

function ChipRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar [mask-image:linear-gradient(to_right,black_calc(100%-32px),transparent)]">
      {children}
    </div>
  );
}

/** Filter pill: near-invisible fill, hairline border; the active outline slides between pills. */
function Chip({
  label,
  count,
  active,
  onClick,
  group,
  title,
  dismissible,
}: {
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
  group: string;
  title?: string;
  small?: boolean;
  dismissible?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={`relative shrink-0 h-7 whitespace-nowrap rounded-box px-2.5 border transition-colors duration-150 ease-out ${
        active
          ? 'border-transparent text-ink'
          : 'border-black/[0.08] bg-black/[0.012] text-muted hover:border-black/[0.16] hover:text-ink'
      }`}
    >
      {active && (
        <motion.span
          layoutId={`chip-${group}`}
          className="absolute -inset-px rounded-box border border-ink/50 bg-black/[0.025]"
          transition={{ duration: DURATION.standard, ease: EASE_OUT }}
        />
      )}
      <span className="relative">
        {label}
        {typeof count === 'number' && (
          <span className="ml-1.5 tabular-nums text-black/30">{count}</span>
        )}
        {dismissible && <span className="ml-1.5 text-black/30">×</span>}
      </span>
    </button>
  );
}

function SidebarIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
      <rect x="2.5" y="3.5" width="13" height="11" rx="2" stroke="currentColor" />
      <path d="M6.5 3.5v11" stroke="currentColor" />
    </svg>
  );
}
