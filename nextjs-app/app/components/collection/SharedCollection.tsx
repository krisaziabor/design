'use client';

/* ─────────────────────────────────────────────────────────
 * A SHARED COLLECTION
 *
 * What someone with a collection's link sees: a welcome that looks like the
 * sign-in page, then the collection itself. The owner's version (/collections/<slug>)
 * is this same page with its words editable, so the two can't differ.
 *
 *   welcome    the wall settles in, the line, the signature, Open
 *   Open       the welcome clears (220ms)
 *   +0ms       the name and introduction settle
 *   +0ms…      the designs settle one after another, as in the library
 *   the foot   the signature writes itself once it's in view
 * ───────────────────────────────────────────────────────── */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion, MotionConfig, useInView } from 'motion/react';
import ElementDetail from '@/app/components/element/ElementDetail';
import { Chip, ChipRow } from '@/app/components/library/Chips';
import LibraryTile from '@/app/components/library/LibraryTile';
import MasonryGrid, { MIN_COLUMN_WIDTH } from '@/app/components/library/MasonryGrid';
import { Signature } from '@/app/components/shell/Signature';
import { arrange, collectionTitle, WELCOME, type CollectionLayout, type CollectionPage, type Show } from '@/app/lib/collection-page';
import { KIND_LABELS, type ItemKind, type LibraryItem } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { stackBySource } from '@/app/lib/source-group';
import { SigninFrame } from '@/app/signin/SigninFrame';
import { action } from '@/app/signin/PasswordForm';
import { toColumns, type WallDesign } from '@/app/signin/wall-layout';
import { Wall } from '@/app/signin/Wall';
import CollectionResources from './CollectionResources';
import IntroText from './IntroText';

const loadItem = () => import('./SharedItem');
const SharedItem = dynamic(loadItem, { ssr: false });

const KIND_ORDER: ItemKind[] = ['image', 'video', 'link', 'gif', 'pdf'];
const WALL_MAX = 18;
const noop = () => {};

/** The owner's editors, in place of the words. */
export type Editing = {
  layout: CollectionLayout;
  welcome: React.ReactNode;
  intro: (open: (id: string) => void) => React.ReactNode;
  footer: React.ReactNode;
};

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const countOf = (page: CollectionPage) =>
  [page.designs.length && plural(page.designs.length, 'design'), page.resources.length && plural(page.resources.length, 'resource')].filter(Boolean).join(', ');

/** The wall takes pictures only: the newest ones, whatever they're a picture of. */
function wallOf(page: CollectionPage) {
  const designs: WallDesign[] = [];
  for (const it of [...page.designs, ...page.resources]) {
    const file = it.image?.split('/').pop();
    if (file && it.aspect && /\.(jpe?g|png|webp)$/.test(file)) designs.push({ id: it.id, title: '', file, aspect: it.aspect });
    if (designs.length === WALL_MAX) break;
  }
  return toColumns(designs);
}

export default function SharedCollection({ page, media, editing }: { page: CollectionPage; media: string; editing?: Editing }) {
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
              page={page}
              media={media}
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

function Welcome({ page, media, welcome, arriving, onOpen }: { page: CollectionPage; media: string; welcome?: React.ReactNode; arriving: boolean; onOpen: () => void }) {
  const columns = useMemo(() => wallOf(page), [page]);
  const opening = arriving && columns.length > 0;
  return (
    <SigninFrame
      wall={columns.length > 0 && <Wall columns={columns} opening={opening} source={{ images: `${media}/images`, files: `${media}/files`, query: '&fit=max&auto=format&q=90' }} />}
      opening={opening}
      write={arriving}
      welcome={welcome ?? <span className="whitespace-pre-line">{page.welcome || WELCOME}</span>}
    >
      <div className="animate-tile-in mt-6 flex flex-col items-start gap-3">
        <div>
          <p className="font-content">{collectionTitle(page.name)}</p>
          <p className="text-muted">{countOf(page)}</p>
        </div>
        <button type="button" onClick={onOpen} onPointerEnter={() => void loadItem()} className={action}>
          Open
        </button>
      </div>
    </SigninFrame>
  );
}

function Collection({ page, editing, itemId, go }: { page: CollectionPage; editing?: Editing; itemId: string | null; go: (patch: Record<string, string | null>, how: 'push' | 'replace') => void }) {
  const layout = editing?.layout ?? page.layout;
  const [show, setShow] = useState<Show>(null);
  const [type, setType] = useState<string | null>(null);
  const [kind, setKind] = useState<ItemKind | null>(null);
  const [lit, setLit] = useState<string | null>(null);

  const byId = useMemo(() => new Map([...page.designs, ...page.resources].map((it) => [it.id, it])), [page]);
  const { grid, list, active } = arrange({ layout, show, designs: page.designs, resources: page.resources, narrowed: Boolean(type || kind) });

  // The pills count what the grid could show, so a type counts within the kind chosen and the other way round.
  const ofType = useMemo(() => grid.filter((it) => !type || it.typeId === type), [grid, type]);
  const ofKind = useMemo(() => grid.filter((it) => !kind || it.kind === kind), [grid, kind]);
  const types = page.types.map((t) => ({ ...t, count: ofKind.filter((it) => it.typeId === t.id).length })).filter((t) => t.count || t.id === type);
  const kinds = KIND_ORDER.map((k) => ({ kind: k, count: ofType.filter((it) => it.kind === k).length })).filter((k) => k.count || k.kind === kind);
  const shown = useMemo(() => ofType.filter((it) => !kind || it.kind === kind), [ofType, kind]);
  const stacked = useMemo(() => stackBySource(shown), [shown]);

  const choose = (next: Show) => {
    setShow(next);
    setType(null);
    setKind(null);
  };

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
    active && (
      <ChipRow key="show" active={active}>
        {layout === 'mixed' && <Chip label="All" count={page.designs.length + page.resources.length} active={active === 'all'} onClick={() => choose(null)} group="show" />}
        <Chip label="Designs" count={page.designs.length} active={active === 'designs'} onClick={() => choose('designs')} group="show" />
        <Chip label="Resources" count={page.resources.length} active={active === 'resources'} onClick={() => choose('resources')} group="show" />
      </ChipRow>
    ),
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
      <header className="animate-tile-in flex flex-col gap-5 px-4 pb-6 pt-8 md:px-6 md:pt-10">
        <div>
          <h1 className="font-content">{collectionTitle(page.name)}</h1>
          <p className="tabular-nums text-muted">{countOf(page)}</p>
        </div>
        {editing ? editing.intro(openItem) : <IntroText intro={page.intro} byId={byId} onOpen={openItem} onPeek={setLit} />}
      </header>

      {pills.length > 0 && <div className="sticky top-0 z-20 flex flex-col gap-2 bg-off-white/90 px-4 py-3 backdrop-blur-md md:px-6">{pills}</div>}

      <div className="flex-1 px-4 pb-20 pt-1 md:px-6">
        {!grid.length && !list.length && <p className="py-16 text-muted">Nothing here yet.</p>}
        {grid.length > 0 && (
          <motion.div key={`${active}|${type}|${kind}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DURATION.fast, ease: EASE_OUT }}>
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
                  tag={it.resourceGroup}
                  pinned={false}
                  canPin={false}
                  caption={false}
                  displayWidth={width}
                  onOpen={openItem}
                  onTogglePin={noop}
                  onHover={noop}
                />
              )}
            />
          </motion.div>
        )}
        <CollectionResources items={list} heading={grid.length > 0} lit={lit} onOpen={openItem} />
      </div>

      <Foot room={Boolean(editing)}>{editing ? editing.footer : page.footer && <p className="whitespace-pre-line">{page.footer}</p>}</Foot>

      <ElementDetail openId={item?.id ?? null} onClose={close}>
        {item && (
          <SharedItem
            item={item}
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

/** The foot of the page: a few words, and whose it is. */
function Foot({ children, room }: { children: React.ReactNode; /** For the owner's bar, which floats over the end of the page. */ room: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.6 });
  return (
    <footer className={`flex flex-col gap-10 border-t border-hairline bg-foot px-4 pt-10 md:px-6 ${room ? 'pb-24' : 'pb-10'}`}>
      {children && <div className="max-w-[560px] leading-[1.55]">{children}</div>}
      <div ref={ref} className="w-[72px]">
        {/* Not drawn until it's looked at, so it's seen being written. */}
        <div className={seen ? undefined : 'invisible'}>
          <Signature key={String(seen)} write={seen} weight={4} />
        </div>
      </div>
    </footer>
  );
}
