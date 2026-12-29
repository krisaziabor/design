'use client';

/* ─────────────────────────────────────────────────────────
 * A SHARED COLLECTION
 *
 * What someone with a collection's link sees: the sign-in page's own wall with a welcome in
 * place of the form, then the collection itself. The owner's version (/collections/<slug>)
 * is this same page with its words editable, so the two can't differ.
 *
 *   welcome    the wall settles in, then the line, then the signature
 *   +2150ms    Open to view shared collection, last
 *   Open       the welcome clears (220ms)
 *   +0ms       the letter settles, then the name and introduction
 *   +200ms     the signature writes itself under the letter
 *   +0ms…      the designs settle one after another, as in the library
 * ───────────────────────────────────────────────────────── */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import ElementDetail from '@/app/components/element/ElementDetail';
import { Chip, ChipRow } from '@/app/components/library/Chips';
import LibraryTile from '@/app/components/library/LibraryTile';
import MasonryGrid, { MIN_COLUMN_WIDTH } from '@/app/components/library/MasonryGrid';
import { Signature } from '@/app/components/shell/Signature';
import { collectionTitle, footnotes, WELCOME, type CollectionPage } from '@/app/lib/collection-page';
import { KIND_LABELS, type ItemKind, type LibraryItem } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { stackBySource } from '@/app/lib/source-group';
import { OPENING } from '@/app/signin/opening';
import { SigninFrame } from '@/app/signin/SigninFrame';
import { action } from '@/app/signin/PasswordForm';
import type { WallTileData } from '@/app/signin/wall-layout';
import { Wall } from '@/app/signin/Wall';
import CollectionResources from './CollectionResources';
import IntroText from './IntroText';

const loadItem = () => import('./SharedItem');
const SharedItem = dynamic(loadItem, { ssr: false });

const KIND_ORDER: ItemKind[] = ['image', 'video', 'link', 'gif', 'pdf'];
const SIGNATURE_WAIT = 200;
const noop = () => {};

/** The owner's editors, in place of the words. */
export type Editing = {
  welcome: React.ReactNode;
  letter: React.ReactNode;
  intro: (slots: { lit: string[]; onNotes: (ids: string[]) => void; onOpen: (id: string) => void; onPeek: (id: string | null) => void }) => React.ReactNode;
};

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const countOf = (page: CollectionPage) =>
  [page.designs.length && plural(page.designs.length, 'design'), page.resources.length && plural(page.resources.length, 'resource')].filter(Boolean).join(' and ');

export default function SharedCollection({ page, wall, editing }: { page: CollectionPage; /** The sign-in page's designs. */ wall: WallTileData[][]; editing?: Editing }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const open = params.has('open');
  // Coming back to the welcome, or straight to the collection, nothing performs a second time.
  const arrived = useRef(!open);

  const go = useCallback(
    (patch: Record<string, string | null>, how: 'push' | 'replace') => {
      const next = new URLSearchParams(window.location.search);
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      const url = next.size ? `${pathname}?${next}` : pathname;
      if (how === 'push') window.history.pushState(null, '', url);
      else window.history.replaceState(null, '', url);
    },
    [pathname],
  );

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait" initial={false} onExitComplete={() => window.scrollTo(0, 0)}>
        {open ? (
          <motion.div key="collection" exit={{ opacity: 0 }} transition={{ duration: DURATION.fast, ease: EASE_OUT }}>
            <Collection page={page} editing={editing} itemId={params.get('item')} go={go} />
          </motion.div>
        ) : (
          <motion.div key="welcome" exit={{ opacity: 0, filter: 'blur(3px)' }} transition={{ duration: DURATION.standard, ease: EASE_OUT }}>
            <Welcome
              wall={wall}
              message={page.welcome || WELCOME}
              welcome={editing?.welcome}
              arriving={arrived.current}
              onOpen={() => {
                arrived.current = false;
                go({ open: '1' }, 'push');
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}

function Welcome({ wall, message, welcome, arriving, onOpen }: { wall: WallTileData[][]; message: string; welcome?: React.ReactNode; arriving: boolean; onOpen: () => void }) {
  const opening = arriving && wall.length > 0;
  // Last of all, once the signature is written. With no wall, the signature starts straight away.
  const buttonAt = arriving ? OPENING.button - (opening ? 0 : OPENING.signature) : 0;
  return (
    <SigninFrame
      wall={wall.length > 0 && <Wall columns={wall} opening={opening} />}
      opening={opening}
      write={arriving}
      welcome={welcome ?? <span className="whitespace-pre-line">{message}</span>}
    >
      <button type="button" onClick={onOpen} onPointerEnter={() => void loadItem()} className={`animate-tile-in mt-4 ${action}`} style={{ animationDelay: `${buttonAt}ms` }}>
        Open to view shared collection
      </button>
    </SigninFrame>
  );
}

function Collection({ page, editing, itemId, go }: { page: CollectionPage; editing?: Editing; itemId: string | null; go: (patch: Record<string, string | null>, how: 'push' | 'replace') => void }) {
  const [type, setType] = useState<string | null>(null);
  const [kind, setKind] = useState<ItemKind | null>(null);
  const [lit, setLit] = useState<string | null>(null);

  const byId = useMemo(() => new Map([...page.designs, ...page.resources].map((it) => [it.id, it])), [page]);
  const grid = page.designs;
  // Type and kind are for designs, so choosing one leaves resources out.
  const list = type || kind ? [] : page.resources;

  // The pills count what the grid could show, so a type counts within the kind chosen and the other way round.
  const ofType = useMemo(() => grid.filter((it) => !type || it.typeId === type), [grid, type]);
  const ofKind = useMemo(() => grid.filter((it) => !kind || it.kind === kind), [grid, kind]);
  const types = page.types.map((t) => ({ ...t, count: ofKind.filter((it) => it.typeId === t.id).length })).filter((t) => t.count || t.id === type);
  const kinds = KIND_ORDER.map((k) => ({ kind: k, count: ofType.filter((it) => it.kind === k).length })).filter((k) => k.count || k.kind === kind);
  const shown = useMemo(() => ofType.filter((it) => !kind || it.kind === kind), [ofType, kind]);
  const stacked = useMemo(() => stackBySource(shown), [shown]);

  // ── Footnotes ──
  /** What the introduction leads to, in order: an item's place in it is its number. */
  const [noted, setNoted] = useState<string[]>(() => [...footnotes(page.intro).keys()]);
  const notes = useMemo(() => new Map(noted.map((id, i) => [id, i + 1])), [noted]);
  const [hovered, setHovered] = useState<string | null>(null);
  /** A tile answers for everything stacked under it. */
  const notedIn = (id: string) => (stacked.stacks.get(id)?.map((it) => it.id) ?? [id]).filter((x) => notes.has(x));
  const hoveredNotes = (hovered ? notedIn(hovered) : []).join(' ');
  const litWords = useMemo(() => (hoveredNotes ? hoveredNotes.split(' ') : []), [hoveredNotes]);

  // ── The open item ──
  const item = itemId ? byId.get(itemId) ?? null : null;
  const walk = stacked.expanded;
  const index = item ? walk.findIndex((it) => it.id === item.id) : -1;
  /** Opened from here, so going back closes it. */
  const pushed = useRef(false);
  const openItem = useCallback(
    (id: string) => {
      pushed.current = true;
      go({ item: id }, 'push');
    },
    [go],
  );
  const close = useCallback(() => {
    if (pushed.current) window.history.back();
    else go({ item: null }, 'replace');
    pushed.current = false;
  }, [go]);
  const step = (by: 1 | -1) => {
    const next = index >= 0 ? walk[index + by] : undefined;
    if (next) go({ item: next.id }, 'replace');
  };

  const keys = useRef<(e: KeyboardEvent) => void>(noop);
  keys.current = (e) => {
    if (!item || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable="true"]')) return;
    if (e.key === 'Escape') close();
    else if (['ArrowRight', 'ArrowDown', 'j'].includes(e.key)) step(1);
    else if (['ArrowLeft', 'ArrowUp', 'k'].includes(e.key)) step(-1);
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    void loadItem();
    const onKey = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // The page behind an open item stays put.
  const covered = Boolean(item);
  useEffect(() => {
    if (!covered) return;
    const root = document.documentElement;
    const bar = window.innerWidth - root.clientWidth;
    root.style.overflow = 'hidden';
    if (bar) root.style.paddingRight = `${bar}px`;
    return () => {
      root.style.overflow = '';
      root.style.paddingRight = '';
    };
  }, [covered]);

  const pills = [
    grid.length > 0 && (types.length > 1 || type) && (
      <ChipRow key="type" active={type ?? 'all'}>
        <Chip label="All" count={ofKind.length} active={!type} onClick={() => setType(null)} group="type" />
        {types.map((t) => (
          <Chip key={t.id} label={t.name} count={t.count} active={type === t.id} onClick={() => setType(type === t.id ? null : t.id)} group="type" />
        ))}
      </ChipRow>
    ),
    grid.length > 0 && (kinds.length > 1 || kind) && (
      <ChipRow key="kind" active={kind}>
        {kinds.map((k) => (
          <Chip key={k.kind} label={KIND_LABELS[k.kind]} count={k.count} active={kind === k.kind} onClick={() => setKind(kind === k.kind ? null : k.kind)} group="kind" />
        ))}
      </ChipRow>
    ),
  ].filter(Boolean);

  return (
    <div className="flex min-h-dvh flex-col bg-off-white text-[14px] leading-[1.4] text-ink">
      {(editing || page.letter) && <Letter>{editing ? editing.letter : <p className="whitespace-pre-line">{page.letter}</p>}</Letter>}

      <header className="animate-tile-in flex flex-col gap-5 px-4 pb-6 pt-8 md:px-6 md:pt-10">
        <div>
          <h1 className="font-content">{collectionTitle(page.name)}</h1>
          <p className="tabular-nums text-muted">{countOf(page)}</p>
        </div>
        {editing ? (
          editing.intro({ lit: litWords, onNotes: setNoted, onOpen: openItem, onPeek: setLit })
        ) : (
          <IntroText intro={page.intro} byId={byId} lit={litWords} onOpen={openItem} onPeek={setLit} />
        )}
      </header>

      {pills.length > 0 && <div className="sticky top-0 z-20 flex flex-col gap-2 bg-off-white/90 px-4 py-3 backdrop-blur-md md:px-6">{pills}</div>}

      <div className={`flex-1 px-4 pt-1 md:px-6 ${editing ? 'pb-28' : 'pb-20'}`}>
        {!grid.length && !list.length && <p className="py-16 text-muted">Nothing here yet.</p>}
        {grid.length > 0 && (
          <motion.div key={`${type}|${kind}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DURATION.fast, ease: EASE_OUT }}>
            <MasonryGrid
              items={stacked.leads}
              minColumnWidth={MIN_COLUMN_WIDTH}
              renderItem={(it: LibraryItem, i, width) => (
                <LibraryTile
                  item={it}
                  index={i}
                  selected={false}
                  cursor={Boolean(lit) && (stacked.leadOf.get(lit!) ?? lit) === it.id}
                  stack={stacked.stacks.get(it.id)?.length}
                  notes={notedIn(it.id).map((x) => notes.get(x)!).sort((a, b) => a - b).join(' ') || undefined}
                  noteLit={lit !== null && (stacked.leadOf.get(lit) ?? lit) === it.id}
                  pinned={false}
                  canPin={false}
                  caption={false}
                  displayWidth={width}
                  onOpen={openItem}
                  onTogglePin={noop}
                  onHover={setHovered}
                />
              )}
            />
          </motion.div>
        )}
        <CollectionResources items={list} heading={grid.length > 0} lit={lit ?? hovered} notes={notes} onOpen={openItem} onHover={setHovered} />
      </div>

      <ElementDetail openId={item?.id ?? null} onClose={close}>
        {item && (
          <SharedItem
            item={item}
            notes={page.notes[item.id]}
            position={index >= 0 ? { index, total: walk.length } : null}
            neighbors={index >= 0 ? [walk[index + 1], walk[index - 1]] : []}
            onPrev={index > 0 ? () => step(-1) : null}
            onNext={index >= 0 && index < walk.length - 1 ? () => step(1) : null}
            onClose={close}
          />
        )}
      </ElementDetail>
    </div>
  );
}

/** What every shared collection opens with: a few words, signed. */
function Letter({ children }: { children: React.ReactNode }) {
  return (
    <section aria-label="Letter" className="animate-tile-in border-b border-hairline bg-letter px-4 py-8 md:px-6 md:py-10">
      <div className="max-w-[560px] leading-[1.55]">{children}</div>
      <Signature write wait={SIGNATURE_WAIT} weight={4} className="mt-4 w-[72px]" />
    </section>
  );
}
