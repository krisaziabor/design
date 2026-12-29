'use client';

import { toggleTheme } from '@/app/lib/theme';
import React, { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion, LayoutGroup, MotionConfig } from 'motion/react';
import { toast } from '@/app/components/shell/toast';
import type { ItemKind, LibraryCollection, LibraryData, LibraryItem, ResourceHit } from '@/app/lib/library-types';
import { KIND_LABELS } from '@/app/lib/library-types';
import { addToResearch, itemChip } from '@/app/components/research/store';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import {
  LABELS,
  LAYOUTS,
  TITLE_MODES,
  cycleSetting,
  setSettings,
  useLibrarySettings,
} from '@/app/lib/library-settings';
import { copyImageAsPng, itemLink } from '@/app/lib/copy-image';
import ElementView, { GO_FURTHER_ID, NOTE_INPUT_ID, relatedFor, usePreloadStills } from '@/app/components/element/ElementView';
import { MAX_PINS, usePins } from '@/app/lib/use-pins';
import { useSavedSearches } from '@/app/lib/use-saved-searches';
import { sameSearch, type SavedSearch } from '@/app/lib/saved-searches';
import { useDialogs } from '@/app/components/shell/Dialog';
import { stackBySource, type Stacked } from '@/app/lib/source-group';
import { newSeed, readSeed, shuffleStacked } from '@/app/lib/shuffle';
import { lift, settle, warm, type Before } from '@/app/lib/shuffle-motion';
import { saveStackOrder } from '@/app/lib/arrange-stack';
import ElementDetail from '@/app/components/element/ElementDetail';
import LibrarySidebar from './LibrarySidebar';
import { SidebarIcon } from '@/app/components/shell/AppSidebar';
import LibraryTile, { CAPTION_PX, tileSrcSet } from './LibraryTile';
import ShuffleButton from './ShuffleButton';
import MasonryGrid from './MasonryGrid';
import LibraryList, { hostOf } from './LibraryList';
import RecentReel from './RecentReel';
import CursorTooltip from './CursorTooltip';
import CommandPalette, { type Command } from './CommandPalette';
import ShortcutsHelp from './ShortcutsHelp';
import DefinitionCard, { useDefinitionHover } from './DefinitionCard';
import DictionaryPeek from './DictionaryPeek';
import AddTray, { type AddTrayHandle } from './AddTray';
import ItemFiling from './ItemFiling';
import { useAccessCount, useReviewCount } from '@/app/components/review/store';
import { reviewCount } from '@/app/lib/capture-types';
import SearchField from './SearchField';
import { Chip, ChipRow } from './Chips';
import CollectionResources from '@/app/components/collection/CollectionResources';
import AddResources, { ADD_RESOURCES_ID } from '@/app/components/collection/AddResources';
import { CollectionShareButton } from '@/app/components/collection/CollectionShare';
import IntroEditor from '@/app/components/collection/IntroEditor';
import { inOrder as asArranged, sharedNames, type Intro } from '@/app/lib/collection-page';
import { COLOR_MATCH, colorScore, inRange, matchesName, parseDateRange, parseSearch, type SearchFilter } from '@/app/lib/search-query';
import { normalizeHex } from '@/app/lib/color';
import { buildIndexEntry, matchesAll, matchReason, SECTION_LABELS, SECTION_ORDER, type MatchSection, type SearchIndexEntry } from '@/app/lib/search-reasons';
import { looksLikeUrl } from '@/app/lib/ingest/client-media';

// DialKit (and its CSS) only loads when the dials are switched on.
const LibraryDials = dynamic(() => import('./LibraryDials'), { ssr: false });
/** DialKit is a design tool: on localhost only, never in the deployed app. */
const DEV = process.env.NODE_ENV === 'development';

const KIND_ORDER: ItemKind[] = ['image', 'video', 'link', 'gif', 'pdf'];
const REEL_SIZE = 10;
const GRID_ASPECT = 4 / 3;
/** After keyboard navigation scrolls the page, ignore the hover events that scrolling causes. */
const HOVER_AFTER_KEY_MS = 400;

/** Search results under a heading saying why they matched; `why` holds a line per item. */
type ResultSection = { key: MatchSection | 'claude'; label: string; items: LibraryItem[]; why: Map<string, string> };

/** Claude's picks for one search. */
type SmartState = { query: string; status: 'loading' | 'done'; picks: { id: string; reason: string }[] | null };

/** URL-backed filters. Type and collection are slugs, so links read well. */
type Filters = {
  type: string | null;
  collection: string | null;
  kind: ItemKind | null;
};

function readFilters(params: URLSearchParams): Filters {
  return {
    type: params.get('type'),
    collection: params.get('collection'),
    kind: (params.get('kind') as ItemKind | null) || null,
  };
}

function isTypingTarget(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}

function signOut() {
  const form = document.createElement('form');
  form.method = 'post';
  form.action = '/api/auth/logout';
  document.body.appendChild(form);
  form.submit();
}

export default function LibraryHome({ data, resources, filed }: { data: LibraryData; resources: ResourceHit[]; /** Resources that are in a collection, whole. */ filed: LibraryItem[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const settings = useLibrarySettings();

  const filters = useMemo(() => readFilters(new URLSearchParams(searchParams.toString())), [searchParams]);
  const previewId = searchParams.get('preview');
  /** Set while the library is shuffled. */
  const seed = readSeed(searchParams.get('shuffle'));

  const [query, setQuery] = useState(() => searchParams.get('q') ?? '');
  // A link like /?q=color:%23ff5a1f fills the search once; the box owns it from then on.
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('q')) return;
    const params = new URLSearchParams(window.location.search);
    params.delete('q');
    const qs = params.toString();
    window.history.replaceState(null, '', qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  }, []);
  const deferredQuery = useDeferredValue(query);
  const [smart, setSmart] = useState<SmartState | null>(null);
  const smartAbort = useRef<AbortController | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [dictionaryOpen, setDictionaryOpen] = useState(false);
  const definition = useDefinitionHover();
  const [cursorId, setCursorId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const lastKeyNavAt = useRef(0);

  // ── Adding + filing ──────────────────────────────────────
  const addRef = useRef<AddTrayHandle>(null);
  const [extraCollections, setExtraCollections] = useState<LibraryCollection[]>([]);
  const allCollections = useMemo(
    () => [...data.collections, ...extraCollections.filter((c) => !data.collections.some((d) => d.id === c.id))],
    [data.collections, extraCollections],
  );
  const onCollectionCreated = useCallback((c: LibraryCollection) => setExtraCollections((list) => [...list, c]), []);
  const existingUrls = useMemo(() => new Set(data.items.map((i) => i.url).filter((u): u is string => Boolean(u))), [data.items]);
  const refreshLibrary = useCallback(() => router.refresh(), [router]);
  const fromChrome = useReviewCount();
  const asks = useAccessCount();
  const toReview = fromChrome + asks;
  const [dropActive, setDropActive] = useState(false);

  // ── URL-backed filter state ───────────────────────────────
  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      // Read the live URL, so two updates in one tick don't overwrite each other.
      const params = new URLSearchParams(window.location.search);
      for (const [k, v] of Object.entries(patch)) {
        if (v) params.set(k, v);
        else params.delete(k);
      }
      const qs = params.toString();
      // Filters and the open item are all client-side: update the URL without asking the
      // server to re-render the Library (Next keeps useSearchParams in sync with this).
      window.history.replaceState(null, '', qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname],
  );

  const selectType = useCallback((slug: string | null) => setParams({ type: slug }), [setParams]);
  const selectCollection = useCallback((slug: string | null) => setParams({ collection: slug }), [setParams]);
  const selectKind = useCallback((k: ItemKind | null) => setParams({ kind: k }), [setParams]);
  const openPreview = useCallback(
    (id: string) => {
      setCursorId(id);
      setParams({ preview: id });
    },
    [setParams],
  );
  const closePreview = useCallback(() => setParams({ preview: null }), [setParams]);
  /** The full page keeps the filters and any shuffle, so its prev/next walks the same list. */
  const fullPageHref = useCallback(
    (id: string) => {
      const params = new URLSearchParams();
      for (const k of ['type', 'collection', 'kind', 'shuffle']) {
        const v = searchParams.get(k);
        if (v) params.set(k, v);
      }
      const qs = params.toString();
      return `/elements/${id}${qs ? `?${qs}` : ''}`;
    },
    [searchParams],
  );

  // ── Pins ─────────────────────────────────────────────────
  const { pinnedIds, togglePin } = usePins();
  const saved = useSavedSearches();
  const { prompt, dialog } = useDialogs();

  // ── Lookups + search index ───────────────────────────────
  const names = useMemo(() => {
    const m = new Map<string, string>();
    data.types.forEach((t) => m.set(t.id, t.name));
    data.collections.forEach((c) => m.set(c.id, c.name));
    return m;
  }, [data]);

  const byId = useMemo(() => new Map([...data.items, ...filed].map((it) => [it.id, it])), [data.items, filed]);
  const collectionById = useMemo(() => new Map(data.collections.map((c) => [c.id, c])), [data.collections]);
  const typeById = useMemo(() => new Map(data.types.map((t) => [t.id, t])), [data.types]);

  const searchIndex = useMemo(() => {
    const m = new Map<string, SearchIndexEntry>();
    for (const it of [...data.items, ...filed]) {
      m.set(
        it.id,
        buildIndexEntry(it, it.typeId ? names.get(it.typeId) ?? null : null, it.collectionIds.map((id) => collectionById.get(id))),
      );
    }
    return m;
  }, [data.items, filed, names, collectionById]);

  // Deleted here: hidden at once, before the refreshed data arrives.
  const [deletedIds, setDeletedIds] = useState<Set<string>>(() => new Set());
  /** Stack orders arranged here, shown at once while they save. */
  const [arranged, setArranged] = useState<Map<string, number>>(() => new Map());

  // ── Filtering ────────────────────────────────────────────
  const activeType = data.types.find((t) => t.slug === filters.type) ?? null;
  const activeCollection = data.collections.find((c) => c.slug === filters.collection) ?? null;
  // What was just written or chosen here, until the library's own data catches up.
  const introsHere = useRef(new Map<string, Intro>());
  const [sharedHere, setSharedHere] = useState<Map<string, boolean>>(() => new Map());
  const isShared = (c: LibraryCollection) => sharedHere.get(c.id) ?? c.shared;
  /** The words of the introduction being pointed at lead to this one. */
  const [litId, setLitId] = useState<string | null>(null);
  /** What the introduction leads to, in order. A tile's place in it is its footnote number. */
  const [noted, setNoted] = useState<string[]>([]);
  const notes = useMemo(() => new Map(activeCollection ? noted.map((id, i) => [id, i + 1]) : []), [activeCollection, noted]);

  const baseItems = useMemo(() => {
    return asArranged(data.items, activeCollection?.order ?? [])
      .filter((it) => {
        if (deletedIds.has(it.id)) return false;
        if (activeType && it.typeId !== activeType.id) return false;
        if (activeCollection && !it.collectionIds.includes(activeCollection.id)) return false;
        return true;
      })
      .map((it) => (arranged.has(it.id) ? { ...it, stackOrder: arranged.get(it.id)! } : it));
  }, [data.items, activeType, activeCollection, deletedIds, arranged]);

  /** A collection's resources, listed under its designs. Type and kind are for designs, so choosing one leaves resources out. */
  const ownResources = useMemo(
    () => (activeCollection && !activeType && !filters.kind ? asArranged(filed.filter((it) => it.collectionIds.includes(activeCollection.id) && !deletedIds.has(it.id)), activeCollection.order) : []),
    [activeCollection, activeType, filters.kind, filed, deletedIds],
  );
  /** Resources can be added where they're listed: on the whole collection, not on part of it. */
  const canAddResources = Boolean(activeCollection && !activeType && !filters.kind && !query.trim());
  const addResources = canAddResources && activeCollection ? <AddResources key={activeCollection.id} collection={activeCollection} resources={resources} /> : undefined;
  /** All of the collection, whatever's filtered out: what its introduction can lead to. */
  const members = useMemo(
    () => (activeCollection ? [...data.items, ...filed].filter((it) => it.collectionIds.includes(activeCollection.id) && !deletedIds.has(it.id)) : []),
    [activeCollection, data.items, filed, deletedIds],
  );

  const kindCounts = useMemo(() => {
    const counts = new Map<ItemKind, number>();
    baseItems.forEach((it) => counts.set(it.kind, (counts.get(it.kind) ?? 0) + 1));
    return counts;
  }, [baseItems]);

  const { visibleItems, sections, candidates, plainIds, terms, byColor, searchFilters } = useMemo(() => {
    const { terms, filters: searchFilters } = parseSearch(deferredQuery);
    const match = (it: LibraryItem, f: SearchFilter) => {
      switch (f.key) {
        case 'project':
        case 'collection':
          return it.collectionIds.some((id) => {
            const c = collectionById.get(id);
            return c ? matchesName(f.value, c.name, c.slug) : false;
          });
        case 'type': {
          const t = it.typeId ? typeById.get(it.typeId) : null;
          return t ? matchesName(f.value, t.name, t.slug) : false;
        }
        case 'kind':
          return matchesName(f.value, it.kind, KIND_LABELS[it.kind], it.fileType);
        case 'by':
          return matchesName(f.value.replace(/^@/, ''), it.creator?.handle?.replace(/^@/, ''), it.creator?.name);
        case 'site':
          return (hostOf(it.url) ?? '').includes(f.value.toLowerCase().replace(/^https?:\/\/(www\.)?/, ''));
        case 'color': {
          const hex = normalizeHex(f.value);
          return hex ? colorScore(it, hex) < COLOR_MATCH : false;
        }
        case 'added': {
          // Half-typed dates don't filter yet; the suggestions show what's expected.
          const range = parseDateRange(f.value);
          return range ? inRange(it.dateAdded, range) : true;
        }
      }
    };
    // What the filters allow, before the search words: smart search picks from these.
    const candidates = baseItems.filter((it) => {
      if (filters.kind && it.kind !== filters.kind) return false;
      return searchFilters.every((f) => match(it, f));
    });
    let list = terms.length ? candidates.filter((it) => matchesAll(searchIndex.get(it.id), terms)) : candidates;
    // Searching by color: closest first.
    const hexes = searchFilters.filter((f) => f.key === 'color').map((f) => normalizeHex(f.value)).filter((h): h is string => Boolean(h));
    if (hexes.length) {
      const score = new Map(list.map((it) => [it.id, Math.max(...hexes.map((h) => colorScore(it, h)))]));
      list = [...list].sort((a, b) => score.get(a.id)! - score.get(b.id)!);
    }
    const unfiltered = !filters.type && !filters.collection && !filters.kind && !terms.length && !searchFilters.length;
    if (unfiltered && pinnedIds.length) {
      const pinned = pinnedIds.map((id) => list.find((it) => it.id === id)).filter(Boolean) as LibraryItem[];
      const set = new Set(pinnedIds);
      list = [...pinned, ...list.filter((it) => !set.has(it.id))];
    }
    const plainIds = list.map((it) => it.id);

    // Searching for words: group results by where the words were found, and add what
    // Claude found when it was asked about this same search.
    const smartPicks = smart && smart.query === deferredQuery.trim() && smart.picks ? smart.picks : [];
    if (!terms.length && !smartPicks.length) return { visibleItems: list, sections: null, candidates, plainIds, terms, byColor: hexes.length > 0, searchFilters };
    const groups = new Map<MatchSection, { items: LibraryItem[]; why: Map<string, string> }>();
    for (const it of list) {
      const { section, why } = matchReason(searchIndex.get(it.id)!, terms);
      const g = groups.get(section) ?? { items: [] as LibraryItem[], why: new Map<string, string>() };
      g.items.push(it);
      if (why) g.why.set(it.id, why);
      groups.set(section, g);
    }
    const sections: ResultSection[] = SECTION_ORDER.filter((k) => groups.has(k)).map((k) => ({
      key: k,
      label: SECTION_LABELS[k],
      ...groups.get(k)!,
    }));
    const shown = new Set(plainIds);
    const allowed = new Set(candidates.map((it) => it.id));
    const picked = smartPicks.filter((p) => allowed.has(p.id) && !shown.has(p.id) && byId.has(p.id));
    if (picked.length) {
      sections.push({
        key: 'claude',
        label: 'Claude also found',
        items: picked.map((p) => byId.get(p.id)!),
        why: new Map(picked.map((p) => [p.id, p.reason])),
      });
    }
    return { visibleItems: sections.flatMap((s) => s.items), sections, candidates, plainIds, terms, byColor: hexes.length > 0, searchFilters };
  }, [baseItems, deferredQuery, filters, searchIndex, pinnedIds, collectionById, typeById, smart, byId]);

  /**
   * Resources the search also found, by their words or by Claude: they live on their own
   * page, so they're listed after everything else. Filters are the library's, so any filter
   * leaves them out.
   */
  const resourceHits = useMemo(() => {
    if (!terms.length || filters.type || filters.collection || filters.kind || searchFilters.length) return [];
    const plain = resources.filter((r) => {
      const all = [r.title, r.url, r.caption, r.look, r.resourceGroup, ...r.noteText].filter(Boolean).join('\n').toLowerCase();
      return terms.every((t) => all.includes(t));
    });
    const had = new Set(plain.map((r) => r.id));
    const picks = smart && smart.query === deferredQuery.trim() && smart.picks ? smart.picks : [];
    const found = picks.flatMap((p) => {
      const item = had.has(p.id) ? undefined : resources.find((r) => r.id === p.id);
      return item ? [{ item, why: p.reason as string | null }] : [];
    });
    return [...plain.map((item) => ({ item, why: null as string | null })), ...found];
  }, [terms, filters, searchFilters, resources, smart, deferredQuery]);

  /** The collection's own list, narrowed by the search like everything else. */
  const listed = useMemo(
    () => (searchFilters.length ? [] : ownResources.filter((it) => matchesAll(searchIndex.get(it.id), terms))),
    [ownResources, searchFilters, terms, searchIndex],
  );

  // ── Smart search ─────────────────────────────────────────
  const smartForQuery = smart && smart.query === deferredQuery.trim() ? smart : null;
  const askClaude = useCallback(async () => {
    const q = deferredQuery.trim();
    if (!terms.length) return toast('Type something to look for first.');
    if (smart?.query === q) return;
    smartAbort.current?.abort();
    const ctrl = new AbortController();
    smartAbort.current = ctrl;
    setSmart({ query: q, status: 'loading', picks: null });
    try {
      const res = await fetch('/api/search/smart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          // Only what the filters on screen allow; the whole library when there are none.
          scope: candidates.length === data.items.length ? null : candidates.map((it) => it.id),
          exclude: [...plainIds, ...resourceHits.map((h) => h.item.id)],
        }),
        signal: ctrl.signal,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Smart search failed');
      const picks = (json.picks ?? []) as { id: string; reason: string }[];
      setSmart({ query: q, status: 'done', picks });
      if (!picks.length) toast('Claude didn’t find anything more.');
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setSmart(null);
      toast(e instanceof Error ? e.message : 'Smart search failed');
    }
  }, [deferredQuery, terms, smart, candidates, plainIds, resourceHits, data.items.length]);
  // A new search drops the last one's request.
  useEffect(() => {
    if (smart && smart.query !== deferredQuery.trim() && smart.status === 'loading') {
      smartAbort.current?.abort();
      setSmart(null);
    }
  }, [deferredQuery, smart]);

  // ── Saved searches ───────────────────────────────────────
  const currentSearch = useMemo(
    () => ({ query: query.trim(), type: filters.type, collection: filters.collection, kind: filters.kind }),
    [query, filters.type, filters.collection, filters.kind],
  );
  const savedMatch = saved.searches.find((s) => sameSearch(s, currentSearch)) ?? null;

  const saveSearch = useCallback(() => {
    if (!currentSearch.query) return toast('Type a search first.');
    const extra = [
      activeType?.name,
      activeCollection?.name.replace(' (project)', ''),
      currentSearch.kind ? KIND_LABELS[currentSearch.kind] : null,
    ].filter(Boolean);
    const picks = smart && smart.query === currentSearch.query && smart.picks ? smart.picks : [];
    const search = { ...currentSearch };
    prompt({
      title: 'Save this search',
      label: 'Name',
      value: [search.query, ...extra].join(' · ').slice(0, 80),
      confirmLabel: 'Save',
    }).then((name) => {
      if (!name) return;
      const s: SavedSearch = {
        key: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        name: name.slice(0, 80),
        ...search,
        picks,
        savedAt: new Date().toISOString(),
      };
      saved.save(s).then((ok) => ok && toast(`Saved “${s.name}”`, { description: 'It’s in the sidebar and ⌘K.' }));
    });
  }, [currentSearch, activeType, activeCollection, smart, saved, prompt]);

  const renameSearch = useCallback(
    async (s: SavedSearch) => {
      const name = await prompt({ title: 'Rename saved search', label: 'Name', value: s.name, confirmLabel: 'Rename' });
      if (!name || name === s.name) return;
      const latest = saved.searches.find((x) => x.key === s.key) ?? s;
      saved.save({ ...latest, name: name.slice(0, 80) }).then((ok) => ok && toast(`Renamed to “${name.slice(0, 80)}”`));
    },
    [saved, prompt],
  );

  const removeSearch = useCallback(
    (s: SavedSearch) => {
      saved.remove(s.key).then((ok) => ok && toast(`Removed “${s.name}”`, { action: { label: 'Undo', onClick: () => saved.save(s) } }));
    },
    [saved],
  );

  /** Back to the whole library. On a saved search its pills go too, since they came with it. */
  const clearSearch = useCallback(() => {
    setQuery('');
    if (savedMatch) setParams({ type: null, collection: null, kind: null, preview: null });
    smartAbort.current?.abort();
    setSmart(null);
  }, [savedMatch, setParams]);

  const openSearch = useCallback(
    (s: SavedSearch) => {
      setQuery(s.query);
      setParams({ type: s.type, collection: s.collection, kind: s.kind, preview: null });
      smartAbort.current?.abort();
      setSmart(s.picks.length ? { query: s.query.trim(), status: 'done', picks: s.picks } : null);
      document.getElementById('library-scroll')?.scrollTo({ top: 0 });
    },
    [setParams],
  );

  // Claude's picks for a saved search are kept with it, so they come back next time.
  useEffect(() => {
    if (!smart || smart.status !== 'done' || !smart.picks || smart.query !== currentSearch.query) return;
    if (!savedMatch || JSON.stringify(savedMatch.picks) === JSON.stringify(smart.picks)) return;
    saved.save({ ...savedMatch, picks: smart.picks });
  }, [smart, savedMatch, currentSearch.query, saved]);

  // Items from the same exact source (a post's four images) show as one stack, led by
  // the first one saved. Each search heading stacks its own items.
  const inOrder = useMemo(() => {
    const parts: Stacked[] = sections ? sections.map((sec) => stackBySource(sec.items)) : [stackBySource(visibleItems)];
    const stacks = new Map<string, LibraryItem[]>();
    const leadOf = new Map<string, string>();
    for (const part of parts) {
      part.stacks.forEach((v, k) => stacks.set(k, v));
      part.leadOf.forEach((v, k) => leadOf.set(k, v));
    }
    return { parts, leads: parts.flatMap((x) => x.leads), expanded: parts.flatMap((x) => x.expanded), stacks, leadOf };
  }, [sections, visibleItems]);
  // Search results keep the order that explains them, an arranged collection keeps its own, and the reel is always the newest.
  const canShuffle = !sections && !activeCollection?.order.length && !byColor && settings.layout !== 'reel' && inOrder.leads.length > 1;
  const stacked = useMemo(() => (seed && canShuffle ? { ...inOrder, ...shuffleStacked(inOrder, seed) } : inOrder), [inOrder, seed, canShuffle]);
  // Every stack in full (a filter can hide some of one), so arranging keeps hidden members in place.
  const allStacks = useMemo(
    () => stackBySource(data.items.filter((it) => !deletedIds.has(it.id)).map((it) => (arranged.has(it.id) ? { ...it, stackOrder: arranged.get(it.id)! } : it))),
    [data.items, deletedIds, arranged],
  );
  /** Rearrange a stack from the order shown (cover first). Shows at once, then saves. */
  const arrangeStack = useCallback(
    (shown: string[]) => {
      const full = allStacks.stacks.get(allStacks.leadOf.get(shown[0]) ?? '')?.map((it) => it.id);
      if (!full) return;
      const visible = new Set(shown);
      let k = 0;
      const next = full.map((id) => (visible.has(id) ? shown[k++] : id));
      const before = arranged;
      setArranged((m) => {
        const n = new Map(m);
        next.forEach((id, i) => n.set(id, i));
        return n;
      });
      saveStackOrder(next).then((ok) => (ok ? refreshLibrary() : setArranged(before)));
    },
    [allStacks, arranged, refreshLibrary],
  );
  /** Move the open item within its stack: to the front, or one place either way. */
  const moveInStack = useCallback(
    (id: string, where: 'cover' | -1 | 1) => {
      const ids = stacked.stacks.get(stacked.leadOf.get(id) ?? '')?.map((it) => it.id);
      if (!ids) return;
      const i = ids.indexOf(id);
      const to = where === 'cover' ? 0 : Math.min(ids.length - 1, Math.max(0, i + where));
      if (to === i) return;
      const next = ids.filter((x) => x !== id);
      next.splice(to, 0, id);
      arrangeStack(next);
      if (to === 0) toast('Made it the cover');
    },
    [stacked, arrangeStack],
  );

  const filterKey = `${filters.type}|${filters.collection}|${filters.kind}|${settings.layout}`;

  /** Every item, each stack's members together: the order the detail view walks. */
  const walkItems = stacked.expanded;
  const leadIdOf = useCallback((id: string | null) => (id ? stacked.leadOf.get(id) ?? id : null), [stacked]);

  // Recent reel: the newest saves (by date, ignoring pins), then everything else as a list.
  const { reelItems, restItems } = useMemo(() => {
    // Search results read as a list under their headings, not a reel.
    if (settings.layout !== 'reel' || sections) return { reelItems: [] as LibraryItem[], restItems: stacked.leads };
    const reel = [...stacked.leads]
      .sort((a, b) => (b.dateAdded ?? '').localeCompare(a.dateAdded ?? ''))
      .slice(0, REEL_SIZE);
    const ids = new Set(reel.map((it) => it.id));
    return { reelItems: reel, restItems: stacked.leads.filter((it) => !ids.has(it.id)) };
  }, [settings.layout, stacked, sections]);

  /** Items j/k walk through, in on-screen order (one per stack). */
  const navItems = settings.layout === 'reel' ? restItems : stacked.leads;


  // ── Item actions ─────────────────────────────────────────
  /** The item shortcuts act on: open item, else keyboard/hover cursor. */
  const targetItem = (previewId && byId.get(previewId)) || (cursorId && byId.get(cursorId)) || null;

  const copyImage = useCallback((item: LibraryItem | null) => {
    if (!item) return toast('Hover or select an item first.');
    toast.promise(copyImageAsPng(item), {
      loading: 'Copying image…',
      success: 'Image copied as PNG',
      error: (e: unknown) => (e instanceof Error ? e.message : 'Couldn’t copy image'),
    });
  }, []);

  const copyLink = useCallback((item: LibraryItem | null) => {
    if (!item) return toast('Hover or select an item first.');
    navigator.clipboard
      .writeText(itemLink(item))
      .then(() => toast(item.url ? 'Source link copied' : 'Library link copied'))
      .catch(() => toast('Couldn’t copy link'));
  }, []);

  const moveCursor = useCallback(
    (delta: number) => {
      // With an item open, walk everything on screen (the reel included), in order.
      // With an item open, step through each stack's members too.
      const list = previewId ? walkItems : navItems;
      if (!list.length) return;
      const at = previewId ?? cursorId;
      const lead = previewId ? null : leadIdOf(at);
      const from = list.findIndex((it) => it.id === at || it.id === lead);
      const nextIndex = from < 0 ? (delta > 0 ? 0 : list.length - 1) : Math.min(list.length - 1, Math.max(0, from + delta));
      const next = list[nextIndex];
      lastKeyNavAt.current = performance.now();
      setCursorId(next.id);
      if (previewId) setParams({ preview: next.id });
      requestAnimationFrame(() =>
        document.querySelector(`[data-item-id="${CSS.escape(next.id)}"]`)?.scrollIntoView({ block: 'nearest' }),
      );
    },
    [cursorId, navItems, previewId, setParams, walkItems, leadIdOf],
  );

  // ── Shuffling ────────────────────────────────────────────
  const ghosts = useRef<HTMLDivElement>(null);
  const lifted = useRef<Before | null>(null);
  /** The view that has been rearranged: its tiles glide into place, so they don't also fade in as new. */
  const rearranged = useRef<string | null>(null);
  const nextShuffle = useRef<{ seed: string | null; from: string | null; ready: Promise<unknown> } | null>(null);
  const shuffling = useRef(false);

  /** Picks the next order and loads what it opens on. Pointing at the button is enough to start. */
  const prepareShuffle = useCallback(
    (to: string | null) => {
      const now = nextShuffle.current;
      if (now && now.from === seed && (now.seed === null) === (to === null)) return now;
      const { leads } = to ? shuffleStacked(inOrder, to) : inOrder;
      const scroller = document.getElementById('library-scroll');
      const onScreen = [...(scroller?.querySelectorAll('[data-item-id]') ?? [])].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.bottom > 0 && r.top < window.innerHeight;
      });
      const width = onScreen[0]?.getBoundingClientRect().width ?? 320;
      const first = leads.slice(0, Math.min(60, Math.ceil(onScreen.length * 1.3)));
      nextShuffle.current = { seed: to, from: seed, ready: warm(first, width, settings.layout === 'list' ? () => undefined : tileSrcSet) };
      return nextShuffle.current;
    },
    [inOrder, seed, settings.layout],
  );

  const rearrange = useCallback(
    async (to: string | null) => {
      const scroller = document.getElementById('library-scroll');
      if (!canShuffle || !scroller || shuffling.current) return;
      shuffling.current = true;
      const next = prepareShuffle(to);
      await next.ready;
      nextShuffle.current = null;
      shuffling.current = false;
      rearranged.current = filterKey;
      lifted.current = lift(scroller);
      setCursorId(null);
      setParams({ shuffle: next.seed });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canShuffle, prepareShuffle, setParams, filterKey],
  );
  useLayoutEffect(() => {
    const before = lifted.current;
    const scroller = document.getElementById('library-scroll');
    lifted.current = null;
    if (before && scroller && ghosts.current) settle(before, scroller, ghosts.current);
  }, [seed]);

  const onHover = useCallback((id: string | null) => {
    setHoverId(id);
    // Hover moves the cursor (so `c` copies what you're pointing at), unless the
    // "hover" was just the page scrolling under a still mouse during keyboard nav.
    if (id && performance.now() - lastKeyNavAt.current > HOVER_AFTER_KEY_MS) setCursorId(id);
  }, []);

  // ── Keyboard ─────────────────────────────────────────────
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandler.current = (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      setHelpOpen(false);
      setPaletteOpen((v) => !v);
      return;
    }
    if (paletteOpen) return;
    if (dictionaryOpen) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setDictionaryOpen(false);
      }
      return;
    }
    if (helpOpen) {
      if (e.key === 'Escape' || e.key === '?') {
        e.preventDefault();
        setHelpOpen(false);
      }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.key === 'Escape') {
      if (document.activeElement === searchRef.current) {
        if (query) clearSearch();
        else searchRef.current?.blur();
        return;
      }
      if (sidebarOpen) return setSidebarOpen(false);
      if (previewId) return closePreview();
      return;
    }
    if (isTypingTarget(e.target)) return;

    const reel = settings.layout === 'reel';
    switch (e.key) {
      case '[':
        setSidebarOpen((v) => !v);
        break;
      case '/':
        searchRef.current?.focus();
        searchRef.current?.select();
        break;
      case 'j':
      case 'ArrowDown':
        moveCursor(1);
        break;
      case 'k':
      case 'ArrowUp':
        moveCursor(-1);
        break;
      case 'ArrowRight':
        // ⌥→ on an open item in a stack: move it later in the stack.
        if (e.altKey && previewId) return moveInStack(previewId, 1);
        if (reel && !previewId) return; // the reel handles ← →
        moveCursor(1);
        break;
      case 'ArrowLeft':
        if (e.altKey && previewId) return moveInStack(previewId, -1);
        if (reel && !previewId) return;
        moveCursor(-1);
        break;
      case 'Enter':
        // A focused button or link handles its own Enter (a menu item, Edit, a note's Delete).
        if ((e.target as HTMLElement | null)?.closest?.('button, a, [role^="menuitem"]')) return;
        if (previewId) {
          router.push(fullPageHref(previewId));
          break;
        }
        if (!cursorId) return;
        openPreview(cursorId);
        break;
      case 'o':
        if (previewId) {
          const url = byId.get(previewId)?.url;
          if (!url) return;
          window.open(url, '_blank', 'noopener,noreferrer');
          break;
        }
        if (!cursorId) return;
        openPreview(cursorId);
        break;
      case 'n':
        if (!previewId) return;
        document.getElementById(NOTE_INPUT_ID)?.focus();
        break;
      case 'f':
        goFurther();
        break;
      case 'c':
        copyImage(targetItem);
        break;
      case 'C':
        copyLink(targetItem);
        break;
      case 'p':
        if (!targetItem) return;
        togglePin(targetItem.id);
        break;
      case '1':
      case '2':
      case '3':
      case '0': {
        // Fewer, bigger tiles; the same number again (or 0) goes back to fitting the window.
        const n = Number(e.key);
        const next = n === settings.columns ? 0 : n;
        setSettings({ columns: next });
        toast(next ? `${next} column${next === 1 ? '' : 's'}` : 'Columns: fit the window');
        break;
      }
      case 'v':
        toast(`Layout: ${LABELS.layout[cycleSetting('layout')]}`);
        break;
      case 't':
        toast(`Titles: ${LABELS.titles[cycleSetting('titles')]}`);
        break;
      case '.':
        if (!DEV) return;
        setSettings({ dials: !settings.dials });
        break;
      case 's':
        // Behind an open item there's nothing to see move.
        if (previewId) return;
        rearrange(seed ? null : newSeed());
        break;
      case 'S':
        if (previewId) return;
        rearrange(newSeed());
        break;
      case '?':
        setHelpOpen(true);
        break;
      case 'a':
        addRef.current?.open();
        break;
      default:
        return;
    }
    e.preventDefault();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Paste a link or image anywhere (outside text fields) to add it.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isTypingTarget(e.target) || !e.clipboardData) return;
      const files = Array.from(e.clipboardData.files);
      if (files.length) {
        e.preventDefault();
        addRef.current?.addFiles(files);
        return;
      }
      const text = e.clipboardData.getData('text/plain').trim();
      const urls = text.split(/\s+/).filter(looksLikeUrl);
      if (urls.length && urls.length <= 20) {
        e.preventDefault();
        urls.forEach((u) => addRef.current?.addUrl(u));
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  // Drop files, or links dragged from another tab, anywhere on the page.
  useEffect(() => {
    let depth = 0;
    const accepts = (e: DragEvent) =>
      !!e.dataTransfer && (e.dataTransfer.types.includes('Files') || e.dataTransfer.types.includes('text/uri-list'));
    const onEnter = (e: DragEvent) => {
      if (!accepts(e)) return;
      depth++;
      setDropActive(true);
    };
    const onLeave = (e: DragEvent) => {
      if (!accepts(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDropActive(false);
    };
    const onOver = (e: DragEvent) => {
      if (accepts(e)) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      if (!accepts(e)) return;
      e.preventDefault();
      depth = 0;
      setDropActive(false);
      const files = Array.from(e.dataTransfer!.files);
      if (files.length) return addRef.current?.addFiles(files);
      const uri = e.dataTransfer!.getData('text/uri-list').split('\n').find((l) => l && !l.startsWith('#'));
      if (uri && looksLikeUrl(uri)) addRef.current?.addUrl(uri.trim());
    };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('dragover', onOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  /** From the open item (or what's marked on it), else the one under the pointer or cursor. */
  const goFurther = useCallback(() => {
    if (previewId) document.getElementById(GO_FURTHER_ID)?.click();
    else if (targetItem?.image) addToResearch(itemChip(targetItem), true);
  }, [previewId, targetItem]);

  // ── ⌘K commands ──────────────────────────────────────────
  const commands = useMemo<Command[]>(() => {
    if (!paletteOpen) return [];
    const out: Command[] = [];
    if (targetItem) {
      out.push(
        { id: 'item-copy', group: 'This item', label: 'Copy image as PNG', hint: 'c', run: () => copyImage(targetItem) },
        { id: 'item-link', group: 'This item', label: 'Copy link', hint: '⇧c', run: () => copyLink(targetItem) },
        {
          id: 'item-pin',
          group: 'This item',
          label: pinnedIds.includes(targetItem.id) ? 'Unpin' : 'Pin to top',
          hint: 'p',
          run: () => togglePin(targetItem.id),
        },
      );
      if (targetItem.image)
        out.push({ id: 'item-further', group: 'This item', label: 'Go further from this item…', keywords: 'research references traits brief similar', hint: 'f', run: goFurther });
      if (!previewId) out.push({ id: 'item-open', group: 'This item', label: 'Open', hint: '↵', run: () => openPreview(targetItem.id) });
      const stackIds = stacked.stacks.get(stacked.leadOf.get(targetItem.id) ?? '')?.map((it) => it.id);
      if (previewId && stackIds) {
        const at = stackIds.indexOf(targetItem.id);
        if (at > 0) {
          out.push({ id: 'stack-cover', group: 'This item', label: 'Make it the stack’s cover', keywords: 'stack thumbnail first lead order group', run: () => moveInStack(targetItem.id, 'cover') });
          out.push({ id: 'stack-earlier', group: 'This item', label: 'Move earlier in its stack', keywords: 'stack order left before', hint: '⌥←', run: () => moveInStack(targetItem.id, -1) });
        }
        if (at < stackIds.length - 1)
          out.push({ id: 'stack-later', group: 'This item', label: 'Move later in its stack', keywords: 'stack order right after', hint: '⌥→', run: () => moveInStack(targetItem.id, 1) });
      }
    }
    LAYOUTS.forEach((l) =>
      out.push({ id: `layout-${l}`, group: 'View', label: `Layout: ${LABELS.layout[l]}`, keywords: 'view', checked: settings.layout === l, run: () => setSettings({ layout: l }) }),
    );
    out.push({
      id: 'theme',
      group: 'View',
      label: 'Switch light / dark mode',
      keywords: 'theme dark light appearance',
      hint: '⇧D',
      run: () => {
        toggleTheme();
      },
    });
    [0, 1, 2, 3].forEach((n) =>
      out.push({
        id: `columns-${n}`,
        group: 'View',
        label: n ? `Columns: ${n}` : 'Columns: fit the window',
        keywords: 'view columns size bigger',
        hint: String(n),
        checked: settings.columns === n,
        run: () => setSettings({ columns: n }),
      }),
    );
    if (canShuffle && !previewId) {
      out.push({ id: 'shuffle', group: 'View', label: seed ? 'Shuffle again' : 'Shuffle the library', keywords: 'random order mix surprise', hint: seed ? '⇧s' : 's', run: () => rearrange(newSeed()) });
      if (seed) out.push({ id: 'unshuffle', group: 'View', label: 'Back to the usual order', keywords: 'shuffle revert reset undo normal sort', hint: 's', run: () => rearrange(null) });
    }
    TITLE_MODES.forEach((m) =>
      out.push({ id: `titles-${m}`, group: 'View', label: `Titles: ${LABELS.titles[m]}`, keywords: 'names hover tooltip captions', checked: settings.titles === m, run: () => setSettings({ titles: m }) }),
    );
    out.push(
      ...(DEV ? [{ id: 'dials', group: 'View', label: settings.dials ? 'Hide layout dials' : 'Show layout dials', keywords: 'dialkit tune', hint: '.', run: () => setSettings({ dials: !settings.dials }) }] : []),
      { id: 'sidebar', group: 'View', label: 'Toggle sidebar', hint: '[', run: () => setSidebarOpen((v) => !v) },
      { id: 'help', group: 'View', label: 'Keyboard shortcuts', hint: '?', run: () => setHelpOpen(true) },
      { id: 'dictionary', group: 'View', label: 'Dictionary: what each Type means', keywords: 'definitions types help', run: () => setDictionaryOpen(true) },
      { id: 'arrange-signin', group: 'View', label: 'Arrange the sign-in page', keywords: 'login wall designs preview order move', run: () => router.push('/signin/arrange') },
      { id: 'go-resources', group: 'View', label: 'Go to Resources', keywords: 'links reading tools', run: () => router.push('/resources') },
    );
    out.push({ id: 'go-research', group: 'View', label: 'Research: plan searches from a brief', keywords: 'research mobbin arena are.na museum go further search screens references brief', run: () => router.push('/research') });
    out.push({ id: 'go-all', group: 'Filter', label: 'All', hint: String(data.items.length), checked: !filters.type, run: () => selectType(null) });
    data.types
      .filter((t) => t.count > 0)
      .forEach((t) =>
        out.push({ id: `type-${t.slug}`, group: 'Filter', label: t.name, keywords: `type ${t.summary ?? ''}`, hint: String(t.count), checked: filters.type === t.slug, run: () => selectType(t.slug) }),
      );
    data.collections
      .filter((c) => c.count > 0)
      .forEach((c) =>
        out.push({ id: `col-${c.slug}`, group: 'Collections', label: c.name, keywords: `collection ${c.description ?? ''}`, hint: String(c.count), checked: filters.collection === c.slug, run: () => selectCollection(c.slug) }),
      );
    if (activeCollection) {
      out.push({ id: 'collection-page', group: 'View', label: `See “${activeCollection.name}” as a shared page`, keywords: 'share visitor preview welcome letter introduction', run: () => router.push(`/collections/${activeCollection.slug}`) });
      if (activeCollection.count > 1) {
        out.push({ id: 'arrange-collection', group: 'View', label: `Arrange “${activeCollection.name}”`, keywords: 'order sort reorder move first drag collection', run: () => router.push(`/collections/${activeCollection.slug}/arrange`) });
      }
      if (canAddResources) {
        out.push({
          id: 'add-resources',
          group: 'View',
          label: `Add resources to “${activeCollection.name}”`,
          keywords: 'collection project theme link file',
          run: () => {
            const el = document.getElementById(ADD_RESOURCES_ID);
            el?.scrollIntoView({ block: 'center' });
            // Once the menu is out of the way.
            window.setTimeout(() => el?.click(), 180);
          },
        });
      }
    }
    KIND_ORDER.forEach((k) =>
      out.push({ id: `kind-${k}`, group: 'Filter', label: KIND_LABELS[k], keywords: 'type kind', checked: filters.kind === k, run: () => selectKind(filters.kind === k ? null : k) }),
    );
    if (query.trim())
      out.push({ id: 'clear-search', group: 'Library', label: savedMatch ? `Leave “${savedMatch.name}”` : 'Clear search', keywords: 'clear reset all everything back exit', run: clearSearch });
    if (query.trim() && !savedMatch) out.push({ id: 'save-search', group: 'Library', label: 'Save this search…', keywords: 'keep bookmark name', run: saveSearch });
    if (savedMatch) {
      out.push({ id: 'rename-search', group: 'Library', label: `Rename “${savedMatch.name}”…`, keywords: 'rename saved search name', run: () => renameSearch(savedMatch) });
      out.push({ id: 'remove-search', group: 'Library', label: `Remove “${savedMatch.name}” from saved searches`, keywords: 'remove delete unsave saved search', run: () => removeSearch(savedMatch) });
    }
    saved.searches.forEach((s) =>
      out.push({ id: `saved-${s.key}`, group: 'Saved searches', label: s.name, keywords: `saved search ${s.query}`, checked: savedMatch?.key === s.key, run: () => openSearch(s) }),
    );
    out.push({ id: 'add', group: 'Library', label: 'Add to library…', keywords: 'upload new link paste save import', hint: 'a', run: () => addRef.current?.open() });
    out.push({
      id: 'review',
      group: 'Library',
      label: toReview ? `Review ${reviewCount(fromChrome, asks).replace(' to review', '')}` : 'Review what the extension saved',
      keywords: 'chrome extension queue captures waiting add all',
      hint: 'g v',
      run: () => router.push('/review'),
    });
    out.push({ id: 'signout', group: 'Account', label: 'Sign out', run: signOut });
    for (const it of data.items) {
      out.push({
        id: `item-${it.id}`,
        group: 'Items',
        label: it.title,
        content: true,
        keywords: `${it.typeId ? names.get(it.typeId) ?? '' : ''} ${hostOf(it.url) ?? ''} ${it.fileType}`,
        run: () => openPreview(it.id),
      });
    }
    return out;
  }, [
    goFurther,
    query,
    savedMatch,
    stacked,
    moveInStack,
    saveSearch,
    clearSearch,
    renameSearch,
    removeSearch,
    saved.searches,
    openSearch,
    copyImage,
    copyLink,
    data,
    filters.type,
    filters.collection,
    filters.kind,
    names,
    router,
    selectCollection,
    selectType,
    openPreview,
    paletteOpen,
    activeCollection,
    canAddResources,
    pinnedIds,
    previewId,
    canShuffle,
    rearrange,
    seed,
    selectKind,
    settings,
    targetItem,
    togglePin,
    toReview,
  ]);

  const previewItem = previewId ? byId.get(previewId) : undefined;
  const filingNode = previewItem ? (
    <ItemFiling
      item={previewItem}
      types={data.types}
      collections={allCollections}
      onCollectionCreated={onCollectionCreated}
      onSaved={(moved) => {
        if (moved) toast('Moved to Resources');
        refreshLibrary();
      }}
    />
  ) : null;

  const showCaption = settings.titles === 'below';
  // Why a search result is here (a note's words, Claude's reason): shown on hover, not under the tile.
  const whyById = useMemo(() => {
    const m = new Map<string, string>();
    sections?.forEach((sec) => sec.why.forEach((v, k) => m.set(k, v)));
    return m;
  }, [sections]);
  const tipOn = Boolean(hoverId) && settings.layout !== 'list' && !paletteOpen;
  const tooltipText = tipOn && settings.titles === 'tooltip' ? byId.get(hoverId!)?.title ?? null : null;
  const tooltipDetail = tipOn ? whyById.get(hoverId!) ?? null : null;

  // ── Detail view ──────────────────────────────────────────
  const previewIndex = previewId ? walkItems.findIndex((it) => it.id === previewId) : -1;
  const previewStack = previewId ? stacked.stacks.get(leadIdOf(previewId)!) ?? null : null;
  const positionLabel =
    [activeType?.name, activeCollection?.name, filters.kind ? KIND_LABELS[filters.kind] : null, deferredQuery.trim() ? `“${deferredQuery.trim()}”` : null]
      .filter(Boolean)
      .join(' · ') || null;
  // Warm the large stills you're likely to open next: either side of the open item, else what you're pointing at.
  usePreloadStills(
    previewIndex >= 0
      ? [walkItems[previewIndex + 1], walkItems[previewIndex - 1], walkItems[previewIndex + 2]]
      : [hoverId ? byId.get(hoverId) : cursorId ? byId.get(cursorId) : null],
  );
  const related = useMemo(() => {
    if (!previewItem) return [];
    // Its own stack shows above; leave those out of “More from”.
    const own = new Set(previewStack?.map((it) => it.id) ?? []);
    return relatedFor(previewItem, own.size ? data.items.filter((it) => !own.has(it.id)) : data.items, allCollections);
  }, [previewItem, previewStack, data.items, allCollections]);

  // The uniform grid's tile width, so tiles can ask for an image that size.
  const [gridEl, setGridEl] = useState<HTMLDivElement | null>(null);
  const [gridWidth, setGridWidth] = useState(0);
  useEffect(() => {
    if (!gridEl) return;
    const ro = new ResizeObserver(([entry]) => setGridWidth(entry.contentRect.width));
    ro.observe(gridEl);
    return () => ro.disconnect();
  }, [gridEl]);
  const gridCols = settings.columns || Math.max(1, Math.floor((gridWidth + settings.gap) / (settings.columnWidth + settings.gap)));
  const gridTileWidth = gridWidth ? (gridWidth - settings.gap * (gridCols - 1)) / gridCols : undefined;

  /** The footnotes a tile answers to: its own, and those of anything stacked under it. */
  const stackIds = (id: string) => stacked.stacks.get(id)?.map((it) => it.id) ?? [id];
  const numbersOf = (id: string) =>
    stackIds(id)
      .flatMap((x) => notes.get(x) ?? [])
      .sort((a, b) => a - b)
      .join(' ') || undefined;
  const hoveredNotes = (hoverId && notes.size ? stackIds(hoverId).filter((x) => notes.has(x)) : []).join(' ');
  const litWords = useMemo(() => (hoveredNotes ? hoveredNotes.split(' ') : []), [hoveredNotes]);

  const renderTile = (it: LibraryItem, i: number, aspect?: number, displayWidth?: number) => (
    <LibraryTile
      item={it}
      index={i}
      selected={leadIdOf(previewId) === it.id}
      cursor={leadIdOf(litId ?? cursorId) === it.id}
      notes={notes.size ? numbersOf(it.id) : undefined}
      noteLit={litId !== null && leadIdOf(litId) === it.id}
      stack={stacked.stacks.get(it.id)?.length}
      pinned={pinnedIds.includes(it.id)}
      canPin={pinnedIds.includes(it.id) || pinnedIds.length < MAX_PINS}
      caption={showCaption}
      aspect={aspect}
      displayWidth={displayWidth}
      settled={rearranged.current === filterKey}
      onOpen={openPreview}
      onTogglePin={togglePin}
      onHover={onHover}
    />
  );

  /** Items in the chosen layout. Why each is here shows on hover, or under the title in a list. */
  const renderItems = (items: LibraryItem[], offset: number, first: boolean, why?: Map<string, string>) => {
    if (settings.layout === 'masonry') {
      return (
        <MasonryGrid
          items={items}
          minColumnWidth={settings.columnWidth}
          columns={settings.columns}
          gap={settings.gap}
          captionPx={showCaption ? CAPTION_PX : 0}
          renderItem={(it, i, colWidth) => renderTile(it, offset + i, undefined, colWidth)}
        />
      );
    }
    if (settings.layout === 'grid') {
      return (
        <div
          ref={first ? setGridEl : undefined}
          className="grid"
          style={{
            gridTemplateColumns: settings.columns
              ? `repeat(${settings.columns}, minmax(0, 1fr))`
              : `repeat(auto-fill, minmax(${settings.columnWidth}px, 1fr))`,
            gap: settings.gap,
          }}
        >
          {items.map((it, i) => (
            <React.Fragment key={it.id}>{renderTile(it, offset + i, GRID_ASPECT, gridTileWidth)}</React.Fragment>
          ))}
        </div>
      );
    }
    return (
      <LibraryList
        items={items}
        names={names}
        selectedId={leadIdOf(previewId)}
        cursorId={leadIdOf(cursorId)}
        stacks={stacked.stacks}
        onOpen={openPreview}
        onHover={onHover}
        why={why}
      />
    );
  };

  const tileVars = {
    '--tile-radius': `${settings.radius}px`,
    '--tile-border': String(settings.border),
  } as React.CSSProperties;

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex h-dvh overflow-hidden bg-off-white text-ink text-[14px] leading-[1.4]" style={tileVars}>
      <LibrarySidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        data={data}
        filters={filters}
        bindDefinition={definition.bind}
        onSelectType={(slug) => {
          selectType(slug);
          setSidebarOpen(false);
        }}
        onSelectCollection={(slug) => {
          selectCollection(slug);
          setSidebarOpen(false);
        }}
        onOpenDictionary={() => {
          setSidebarOpen(false);
          setDictionaryOpen(true);
        }}
        savedSearches={saved.searches}
        activeSavedKey={savedMatch?.key ?? null}
        onOpenSaved={(s) => {
          // Clicking the one you're on leaves it, like a Collection.
          if (savedMatch?.key === s.key) clearSearch();
          else openSearch(s);
          setSidebarOpen(false);
        }}
        onRenameSaved={renameSearch}
        onRemoveSaved={removeSearch}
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
            <SearchField
              value={query}
              onChange={setQuery}
              inputRef={searchRef}
              data={data}
              onAsk={askClaude}
              onClear={clearSearch}
              clearLabel={savedMatch ? `Leave “${savedMatch.name}”` : 'Clear search'}
            />
            {terms.length > 0 && (!smartForQuery || smartForQuery.status === 'loading') && (
              <button
                type="button"
                onClick={askClaude}
                disabled={smartForQuery?.status === 'loading'}
                className="shrink-0 inline-flex items-center gap-1.5 h-7 px-2 rounded-box border border-black/[0.08] text-muted hover:text-ink hover:border-black/[0.16] disabled:hover:text-muted disabled:hover:border-black/[0.08] transition-colors duration-150 ease-out"
                title="Claude looks for the meaning, not just these words  ⌘↵"
              >
                {smartForQuery?.status === 'loading' ? (
                  <>
                    <span className="h-[7px] w-[7px] rounded-full bg-muted motion-safe:animate-pulse" aria-hidden />
                    Looking
                  </>
                ) : (
                  'Ask Claude'
                )}
              </button>
            )}
            {query.trim() && (
              <button
                type="button"
                onClick={() => (savedMatch ? removeSearch(savedMatch) : saveSearch())}
                aria-pressed={Boolean(savedMatch)}
                className={`shrink-0 h-7 px-2 rounded-box border transition-colors duration-150 ease-out ${
                  savedMatch ? 'border-black/[0.16] text-ink' : 'border-black/[0.08] text-muted hover:text-ink hover:border-black/[0.16]'
                }`}
                title={savedMatch ? 'Saved. Click to remove it from the saved searches' : 'Save this search to the sidebar and ⌘K'}
              >
                {savedMatch ? 'Saved' : 'Save'}
              </button>
            )}
            <span className="hidden sm:block text-muted tabular-nums whitespace-nowrap">
              {(visibleItems.length + listed.length).toLocaleString()}
            </span>
            {canShuffle && (
              <ShuffleButton
                shuffled={Boolean(seed)}
                onPrepare={() => prepareShuffle(seed ? null : newSeed())}
                onClick={() => rearrange(seed ? null : newSeed())}
              />
            )}
            {activeCollection && activeCollection.count > 1 && (
              <Link
                href={`/collections/${activeCollection.slug}/arrange`}
                className="hidden h-7 shrink-0 items-center rounded-box border border-black/[0.08] px-2 text-muted transition-colors duration-150 ease-out hover:border-black/[0.16] hover:text-ink sm:flex"
                title="Choose what comes first"
              >
                Arrange
              </Link>
            )}
            {activeCollection && (
              <CollectionShareButton
                collection={{ ...activeCollection, shared: isShared(activeCollection) }}
                onChanged={(on) => {
                  setSharedHere((m) => new Map(m).set(activeCollection.id, on));
                  refreshLibrary();
                }}
              />
            )}
            {toReview > 0 && (
              <Link
                href="/review"
                className="flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-box border border-black/[0.08] px-2 text-muted transition-colors duration-150 ease-out hover:border-black/[0.16] hover:text-ink"
                title={`${reviewCount(fromChrome, asks)}  g v`}
              >
                Review
                <span aria-hidden className="ml-0.5 h-[7px] w-[7px] rounded-full bg-yellow-400" />
                <span className="tabular-nums text-ink">{toReview}</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => addRef.current?.open()}
              className="h-7 px-2 rounded-box border border-black/[0.08] text-muted hover:text-ink hover:border-black/[0.16] transition-colors duration-150 ease-out"
              title="Add to library  a"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden sm:block h-7 px-2 rounded-box border border-black/[0.08] text-muted hover:text-ink hover:border-black/[0.16] transition-colors duration-150 ease-out"
              title="Command menu"
            >
              ⌘K
            </button>
          </div>

          {/* Filters */}
          <LayoutGroup>
            <div className="px-4 md:px-6 pb-3 flex flex-col gap-2">
              <ChipRow active={filters.type ?? 'all'}>
                <Chip label="All" count={data.items.length} active={!filters.type} onClick={() => selectType(null)} group="type" />
                {data.types
                  .filter((t) => t.count > 0)
                  .map((t) => (
                    <Chip
                      key={t.id}
                      label={t.name}
                      count={t.count}
                      active={filters.type === t.slug}
                      onClick={() => selectType(filters.type === t.slug ? null : t.slug)}
                      group="type"
                      hoverProps={definition.bind({ kind: 'type', type: t })}
                    />
                  ))}
                <button
                  type="button"
                  onClick={() => {
                    definition.close();
                    setDictionaryOpen(true);
                  }}
                  className="shrink-0 h-7 w-7 rounded-box border border-black/[0.08] text-muted hover:text-ink hover:border-black/[0.16] transition-colors duration-150 ease-out"
                  aria-label="Dictionary: what each Type means"
                  title="Dictionary"
                >
                  ?
                </button>
              </ChipRow>
              <ChipRow active={filters.kind}>
                {activeCollection && (
                  <>
                    <Chip
                      label={activeCollection.name}
                      count={activeCollection.count}
                      active
                      onClick={() => selectCollection(null)}
                      group="collection"
                      dismissible
                      hoverProps={definition.bind({ kind: 'note', title: activeCollection.name, body: activeCollection.description })}
                    />
                    <span className="mx-1 h-3 w-px bg-hairline shrink-0" aria-hidden />
                  </>
                )}
                {KIND_ORDER.filter((k) => kindCounts.get(k)).map((k) => (
                  <Chip
                    key={k}
                    label={KIND_LABELS[k]}
                    count={kindCounts.get(k) ?? 0}
                    active={filters.kind === k}
                    onClick={() => selectKind(filters.kind === k ? null : k)}
                    group="kind"
                  />
                ))}
              </ChipRow>
              {(activeCollection?.description || activeType?.summary) && (
                <p className="font-content text-muted italic max-w-2xl pt-1">
                  {activeCollection?.description ?? activeType?.summary}
                </p>
              )}
            </div>
          </LayoutGroup>
        </div>

        {/* Old pictures on their way out while the library is shuffled */}
        <div ref={ghosts} aria-hidden inert className="pointer-events-none fixed inset-0 z-10 list-none overflow-hidden" />

        {/* Items */}
        <div className="px-4 md:px-6 pt-2 pb-16">
          {activeCollection && !terms.length && !searchFilters.length && (
            <div className="mb-7 mt-2">
              <IntroEditor
                key={activeCollection.id}
                collectionId={activeCollection.id}
                intro={introsHere.current.get(activeCollection.id) ?? activeCollection.intro}
                items={members}
                lit={litWords}
                onChange={(intro) => introsHere.current.set(activeCollection.id, intro)}
                onNotes={setNoted}
                onOpen={openPreview}
                onPeek={setLitId}
              />
            </div>
          )}
          {visibleItems.length === 0 && resourceHits.length === 0 && listed.length === 0 && !addResources ? (
            <div className="py-24 text-center text-muted">
              <p>Nothing here{query ? <> for “{query}”</> : null}.</p>
              {terms.length > 0 &&
                (smartForQuery?.status === 'loading' ? (
                  <SmartLooking className="mt-4 justify-center" />
                ) : smartForQuery ? (
                  <p className="mt-2">Claude didn’t find anything either.</p>
                ) : (
                  <button
                    type="button"
                    onClick={askClaude}
                    className="mt-4 h-7 px-2.5 rounded-box border border-black/[0.08] text-ink hover:border-black/[0.16] transition-colors duration-150 ease-out"
                    title="Ask Claude  ⌘↵"
                  >
                    Ask Claude to look
                  </button>
                ))}
            </div>
          ) : (
            <motion.div
              key={filterKey}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: DURATION.fast, ease: EASE_OUT }}
              // One column reads as a feed: keep it to a comfortable width.
              className={settings.columns === 1 ? 'mx-auto max-w-[1040px]' : undefined}
            >
              {sections ? (
                <>
                  {!sections.length && !listed.length && smartForQuery?.status !== 'loading' && <p className="mt-2 text-muted">Nothing in the library, but {resourceHits.length === 1 ? 'a resource fits' : 'some resources fit'}.</p>}
                  {sections.map((sec, si) => {
                    const offset = stacked.parts.slice(0, si).reduce((n, x) => n + x.leads.length, 0);
                    return (
                      <section key={sec.key} className={si > 0 ? 'mt-10' : undefined} aria-label={sec.label}>
                        <h2 className="mb-3 flex items-baseline gap-2 font-content italic text-muted">
                          {sec.label}
                          <span className="not-italic font-sans tabular-nums text-muted/70">{sec.items.length}</span>
                        </h2>
                        {renderItems(stacked.parts[si]?.leads ?? sec.items, offset, si === 0, sec.why.size > 0 ? sec.why : undefined)}
                      </section>
                    );
                  })}
                  <CollectionResources items={listed} heading={sections.length > 0} lit={litId ?? hoverId} notes={notes} onOpen={openPreview} onHover={onHover} />
                  <ResourceHits hits={resourceHits} />
                  {smartForQuery?.status === 'loading' && <SmartLooking className="mt-10" />}
                </>
              ) : (
                <>
                  {settings.layout !== 'reel' && stacked.leads.length > 0 && renderItems(stacked.leads, 0, true)}
                  {settings.layout === 'reel' && reelItems.length > 0 && (
                    <>
                      <RecentReel
                        items={reelItems}
                        names={names}
                        seconds={settings.reelSeconds}
                        keyboardActive={!previewId && !paletteOpen && !helpOpen}
                        onOpen={openPreview}
                      />
                      {restItems.length > 0 && (
                        <>
                          <p className="mb-2 font-content italic text-muted">Earlier</p>
                          <LibraryList
                            items={restItems}
                            names={names}
                            selectedId={leadIdOf(previewId)}
                            cursorId={leadIdOf(cursorId)}
                            stacks={stacked.stacks}
                            onOpen={openPreview}
                            onHover={onHover}
                          />
                        </>
                      )}
                    </>
                  )}
                  <CollectionResources items={listed} heading={visibleItems.length > 0} lit={litId ?? hoverId} notes={notes} add={addResources} onOpen={openPreview} onHover={onHover} />
                </>
              )}
            </motion.div>
          )}
        </div>
      </main>

      <ElementDetail
        openId={previewItem ? previewItem.id : null}
        onClose={closePreview}
      >
        {previewItem && (
            <ElementView
              item={previewItem}
              variant="overlay"
              position={previewIndex >= 0 ? { index: previewIndex, total: walkItems.length, label: positionLabel } : null}
              onPrev={previewIndex > 0 ? () => moveCursor(-1) : null}
              onNext={previewIndex >= 0 && previewIndex < walkItems.length - 1 ? () => moveCursor(1) : null}
              stack={previewStack ? { items: previewStack, onOpen: openPreview, onArrange: arrangeStack } : null}
              onClose={closePreview}
              fullPageHref={fullPageHref(previewItem.id)}
              pin={{ pinned: pinnedIds.includes(previewItem.id), toggle: () => togglePin(previewItem.id) }}
              labels={{
                type: previewItem.typeId ? names.get(previewItem.typeId) ?? null : null,
                collections: previewItem.collectionIds.map((id) => names.get(id)).filter((n): n is string => Boolean(n)),
                sharedIn: sharedNames(previewItem, data.collections.map((c) => ({ ...c, shared: isShared(c) }))),
              }}
              onFindColor={(hex) => {
                setQuery(`color:${hex} `);
                closePreview();
              }}
              filing={filingNode}
              related={related}
              onOpenRelated={openPreview}
              onDeleted={(id) => {
                const next = walkItems[previewIndex + 1] ?? walkItems[previewIndex - 1];
                setDeletedIds((s) => new Set(s).add(id));
                if (next && next.id !== id) openPreview(next.id);
                else closePreview();
                refreshLibrary();
              }}
            />
        )}
      </ElementDetail>

      <CursorTooltip text={tooltipText} detail={tooltipDetail} />
      {dialog}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} searchOnly={['Items']} />
      <ShortcutsHelp open={helpOpen} onClose={() => setHelpOpen(false)} />
      <DefinitionCard
        state={definition.state}
        onKeep={definition.keep}
        onLeave={definition.hide}
        onOpenDictionary={() => {
          definition.close();
          setDictionaryOpen(true);
        }}
      />
      <DictionaryPeek
        open={dictionaryOpen}
        onClose={() => setDictionaryOpen(false)}
        types={data.types}
        collections={data.collections}
        onPickType={(slug) => {
          setDictionaryOpen(false);
          selectType(slug);
        }}
      />
      <AddTray
        ref={addRef}
        types={data.types}
        collections={allCollections}
        existingUrls={existingUrls}
        onCollectionCreated={onCollectionCreated}
        onSaved={refreshLibrary}
      />
      <AnimatePresence>
        {dropActive && (
          <motion.div
            key="drop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-off-white/70 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ scale: 0.98 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.98 }}
              transition={{ duration: DURATION.standard, ease: EASE_OUT }}
              className="absolute inset-3 rounded-[8px] border border-dashed border-ink/30 flex items-center justify-center"
            >
              <p className="font-content text-[18px] text-ink">Drop to add to the library</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {DEV && settings.dials && <LibraryDials />}
    </div>
    </MotionConfig>
  );
}

/** Resources a search found, opening at their source as they do on the Resources page. */
function ResourceHits({ hits }: { hits: { item: ResourceHit; why: string | null }[] }) {
  if (!hits.length) return null;
  return (
    <section className="mt-10 max-w-[880px]" aria-label="In Resources">
      <h2 className="mb-2 flex items-baseline gap-2 font-content italic text-muted">
        In Resources
        <span className="not-italic font-sans tabular-nums text-muted/70">{hits.length}</span>
      </h2>
      <ul className="border-t border-hairline">
        {hits.map(({ item, why }) => (
          <li key={item.id} className="border-b border-hairline">
            <a
              href={item.url ?? `/elements/${item.id}`}
              {...(item.url ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              className="group grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5 transition-colors duration-150 ease-out hover:bg-black/[0.02]"
            >
              <span className="min-w-0">
                <span className="block truncate font-content group-hover:text-ink">{item.title}</span>
                {why && <span className="block text-muted">{why}</span>}
              </span>
              <span className="flex items-baseline gap-4 text-muted">
                <span className="hidden max-w-[220px] truncate sm:inline">{hostOf(item.url)}</span>
                <span>{item.resourceGroup}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Where Claude's picks will appear, while it looks. */
function SmartLooking({ className = '' }: { className?: string }) {
  return (
    <p className={`flex items-center gap-2 font-content italic text-muted ${className}`} role="status">
      <span className="h-[7px] w-[7px] rounded-full bg-muted motion-safe:animate-pulse" aria-hidden />
      Claude is looking through the library…
    </p>
  );
}
