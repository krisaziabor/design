'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import type { ResourceHit } from '@/app/lib/library-types';
import { hostOf } from '@/app/lib/related';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { fileResource } from '@/app/components/resources/ResourceFiling';
import { CARD } from './IntroEditor';

/** The button's id, so the command menu can press it. */
export const ADD_RESOURCES_ID = 'add-resources';
const HEIGHT = 360;

/** Puts resources in the collection on the page, or takes them out: a list of all of them, with a tick by those that are in. */
export default function AddResources({ collection, resources }: { collection: { id: string; name: string }; resources: ResourceHit[] }) {
  const [at, setAt] = useState<DOMRect | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = (refocus: boolean) => {
    setAt(null);
    if (refocus) button.current?.focus();
  };
  return (
    <>
      <button
        ref={button}
        id={ADD_RESOURCES_ID}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={at !== null}
        onClick={() => setAt((was) => (was ? null : button.current!.getBoundingClientRect()))}
        className="-my-1 rounded-box px-1.5 py-1 text-muted outline-none transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink focus-visible:bg-black/[0.04]"
      >
        Add resources…
      </button>
      {typeof document !== 'undefined' &&
        createPortal(<AnimatePresence>{at && <Card key="card" at={at} button={button} collection={collection} resources={resources} onClose={close} />}</AnimatePresence>, document.body)}
    </>
  );
}

function Card({ at, button, collection, resources, onClose }: { at: DOMRect; button: React.RefObject<HTMLButtonElement | null>; collection: { id: string; name: string }; resources: ResourceHit[]; onClose: (refocus: boolean) => void }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  /** Where each one changed here is filed now. */
  const [changed, setChanged] = useState<Map<string, string[]>>(new Map());
  const card = useRef<HTMLDivElement>(null);
  const saves = useRef<Promise<unknown>>(Promise.resolve());
  const idsOf = (r: ResourceHit) => changed.get(r.id) ?? r.collectionIds;

  // Those already in come first, and stay put while they're ticked and unticked.
  const ordered = useMemo(() => {
    const has = (r: ResourceHit) => Number(r.collectionIds.includes(collection.id));
    return [...resources].sort((a, b) => has(b) - has(a));
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const found = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return ordered.filter((r) => {
      const all = [r.title, hostOf(r.url), r.look, r.caption, r.resourceGroup, ...r.noteText].filter(Boolean).join(' ').toLowerCase();
      return words.every((w) => all.includes(w));
    });
  }, [ordered, q]);
  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    card.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const finish = useRef(onClose);
  finish.current = onClose;
  useEffect(() => {
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!card.current?.contains(t) && !button.current?.contains(t)) finish.current(false);
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [button]);

  const toggle = (r: ResourceHit) => {
    const was = idsOf(r);
    const next = was.includes(collection.id) ? was.filter((id) => id !== collection.id) : [...was, collection.id];
    setChanged((m) => new Map(m).set(r.id, next));
    saves.current = saves.current.then(async () => {
      if (await fileResource(r.id, { collectionIds: next })) router.refresh();
      else setChanged((m) => new Map(m).set(r.id, was));
    });
  };

  const below = at.bottom + HEIGHT + 14 < window.innerHeight || at.top < HEIGHT;
  return (
    <motion.div
      ref={card}
      role="dialog"
      aria-label={`Add resources to ${collection.name}`}
      initial={{ opacity: 0, y: below ? -4 : 4, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.1 } }}
      transition={{ duration: DURATION.fast, ease: EASE_OUT }}
      style={{
        left: Math.max(8, Math.min(at.left, window.innerWidth - 428)),
        ...(below ? { top: Math.max(8, Math.min(at.bottom + 6, window.innerHeight - HEIGHT - 8)) } : { bottom: window.innerHeight - at.top + 6 }),
        maxHeight: HEIGHT,
      }}
      className={`${CARD} flex w-[420px] max-w-[calc(100vw-16px)] flex-col overflow-hidden`}
    >
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
          if (by) {
            e.preventDefault();
            setActive((a) => Math.max(0, Math.min(found.length - 1, a + by)));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (found[active]) toggle(found[active]);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onClose(true);
          }
        }}
        placeholder="Find a resource…"
        aria-label="Find a resource"
        spellCheck={false}
        className="h-10 shrink-0 border-b border-hairline bg-transparent px-3 outline-none placeholder:text-muted"
      />
      <div className="min-h-0 overflow-y-auto overscroll-contain p-1">
        {found.length === 0 && <p className="px-2 py-1.5 text-muted">No resource like that.</p>}
        {found.map((r, i) => {
          const on = idsOf(r).includes(collection.id);
          return (
            <button
              key={r.id}
              type="button"
              aria-pressed={on}
              data-active={i === active}
              onPointerMove={() => setActive(i)}
              onClick={() => toggle(r)}
              className={`flex h-8 w-full items-center gap-2 rounded-box px-2 text-left ${i === active ? 'bg-black/[0.04]' : ''}`}
            >
              <span aria-hidden className="flex w-3 shrink-0 justify-center">
                {on && (
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                    <path d="M2.5 6.2 5 8.5l4.5-5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </span>
              <span className="min-w-0 flex-1 truncate font-content">{r.title}</span>
              <span className="max-w-[140px] shrink-0 truncate text-muted">{hostOf(r.url) ?? r.resourceGroup}</span>
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}
