'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import type { LibraryCollection, LibraryTypeDef } from '@/app/lib/library-types';
import { RESOURCE_GROUPS } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

export type Filing = {
  section: 'library' | 'resources';
  typeId: string | null;
  resourceGroup: string | null;
  collectionIds: string[];
};

export const EMPTY_FILING: Filing = { section: 'library', typeId: null, resourceGroup: null, collectionIds: [] };

export async function createCollection(name: string): Promise<LibraryCollection> {
  const res = await fetch('/api/library-collections', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Could not create collection');
  return json.collection;
}

/**
 * Three tiers: where it lives (Library or Resources), then its Type (or Resources
 * group), then any number of Collections, with inline creation of a new one.
 */
export default function FilingEditor({
  value,
  onChange,
  types,
  collections,
  onCollectionCreated,
  idPrefix,
  disabled,
  rows,
  fixedSection,
  startAdding = false,
}: {
  value: Filing;
  onChange: (next: Filing) => void;
  types: LibraryTypeDef[];
  collections: LibraryCollection[];
  onCollectionCreated?: (c: LibraryCollection) => void;
  /** Unique per editor so the sliding highlight doesn't jump between editors. */
  idPrefix: string;
  disabled?: boolean;
  /** Label each tier on its left (the detail view's property list) instead of stacking them bare. */
  rows?: boolean;
  /** Leave out the choice between Library and Resources. */
  fixedSection?: boolean;
  /** Open ready to find a collection. */
  startAdding?: boolean;
}) {
  const [adding, setAdding] = useState(startAdding);
  const addBtnRef = useRef<HTMLButtonElement>(null);
  const isResources = value.section === 'resources';
  const selected = value.collectionIds
    .map((id) => collections.find((c) => c.id === id))
    .filter((c): c is LibraryCollection => Boolean(c));

  return (
    <LayoutGroup id={idPrefix}>
      <div className={`flex flex-col ${rows ? 'gap-2.5' : 'gap-2'} ${disabled ? 'pointer-events-none opacity-60' : ''}`}>
        {/* Tier 1: where it lives */}
        {!fixedSection && (
        <Field rows={rows} label="Section" tall>
        <div
          role="radiogroup"
          aria-label="Section"
          className={`relative grid grid-cols-2 p-0.5 rounded-[5px] bg-off-white-dark ${rows ? 'w-[188px]' : ''}`}
        >
          {(['library', 'resources'] as const).map((sec) => {
            const on = value.section === sec;
            return (
              <button
                key={sec}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() =>
                  onChange({
                    ...value,
                    section: sec,
                    resourceGroup: sec === 'resources' ? value.resourceGroup ?? 'Reading' : value.resourceGroup,
                  })
                }
                className={`relative ${rows ? 'h-6' : 'h-7'} rounded-box transition-colors duration-150 ease-out ${
                  on ? 'text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {on && (
                  <motion.span
                    layoutId="filing-section"
                    style={{ borderRadius: 4 }}
                    className="absolute inset-0 rounded-box bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.08),0_0_0_1px_rgba(0,0,0,0.04)]"
                    transition={{ type: 'spring', duration: 0.3, bounce: 0.1 }}
                  />
                )}
                <span className="relative">{sec === 'library' ? 'Library' : 'Resources'}</span>
              </button>
            );
          })}
        </div>
        </Field>
        )}

        {/* Tier 2: the Type, or the Resources group. Both sets share one grid cell, so the
            editor keeps the height of the taller set and nothing around it moves on switch. */}
        <Field rows={rows} label={isResources ? 'Group' : 'Type'}>
        <div className="grid">
          {(['library', 'resources'] as const).filter((sec) => !fixedSection || sec === value.section).map((sec) => {
            const on = value.section === sec;
            return (
              <motion.div
                key={sec}
                initial={false}
                animate={{ opacity: on ? 1 : 0, filter: on ? 'blur(0px)' : 'blur(2px)' }}
                transition={{ duration: 0.14, ease: EASE_OUT }}
                aria-hidden={!on}
                inert={!on}
                className={`[grid-area:1/1] flex flex-wrap content-start gap-1 ${on ? '' : 'pointer-events-none'}`}
              >
                {sec === 'resources'
                  ? RESOURCE_GROUPS.map((g) => (
                      <Option
                        key={g}
                        label={g}
                        active={on && value.resourceGroup === g}
                        group="resource"
                        onClick={() => onChange({ ...value, resourceGroup: g })}
                      />
                    ))
                  : types.map((t) => (
                      <Option
                        key={t.id}
                        label={t.name}
                        active={on && value.typeId === t.id}
                        group="type"
                        onClick={() => onChange({ ...value, typeId: t.id })}
                      />
                    ))}
              </motion.div>
            );
          })}
        </div>
        </Field>

        {/* Tier 3: Collections */}
        <Field rows={rows} label="Collections">
        <div className="flex flex-wrap items-center gap-1">
          <AnimatePresence initial={false} mode="popLayout">
            {selected.map((c) => (
              <motion.button
                key={c.id}
                layout
                type="button"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: DURATION.fast, ease: EASE_OUT }}
                onClick={() => onChange({ ...value, collectionIds: value.collectionIds.filter((id) => id !== c.id) })}
                className="group h-6 px-1.5 rounded-box bg-off-white-dark text-ink flex items-center gap-1 whitespace-nowrap"
                title="Remove from collection"
              >
                {c.name}
                <span className="text-muted group-hover:text-ink transition-colors duration-150 ease-out" aria-hidden>
                  ×
                </span>
              </motion.button>
            ))}
          </AnimatePresence>
          <button
            ref={addBtnRef}
            type="button"
            onClick={() => setAdding((v) => !v)}
            aria-expanded={adding}
            className="h-6 px-1.5 rounded-box text-muted hover:text-ink transition-colors duration-150 ease-out"
          >
            {rows ? 'Add…' : '+ Collection'}
          </button>
        </div>

        <AnimatePresence initial={false}>
          {adding && (
            <CollectionSearch
              key="search"
              collections={collections}
              exclude={value.collectionIds}
              ignoreRef={addBtnRef}
              onClose={() => setAdding(false)}
              onPick={(c) => onChange({ ...value, collectionIds: [...value.collectionIds, c.id] })}
              onCreated={(c) => {
                onCollectionCreated?.(c);
                onChange({ ...value, collectionIds: [...value.collectionIds, c.id] });
              }}
            />
          )}
        </AnimatePresence>
        </Field>
      </div>
    </LayoutGroup>
  );
}

/** One labelled row of the property list; a bare passthrough when stacked. */
export function Field({
  rows = true,
  label,
  tall,
  children,
}: {
  rows?: boolean;
  label: string;
  /** Match a 28px control instead of 24px chips. */
  tall?: boolean;
  children: React.ReactNode;
}) {
  if (!rows) return <>{children}</>;
  return (
    <div className="grid grid-cols-[88px_minmax(0,1fr)] items-start gap-3">
      <span className={`${tall ? 'leading-7' : 'leading-6'} truncate text-muted`}>{label}</span>
      <div className="flex min-w-0 flex-col gap-1.5">{children}</div>
    </div>
  );
}

function Option({
  label,
  active,
  onClick,
  group,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  group: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`relative h-6 px-1.5 rounded-box whitespace-nowrap transition-colors duration-150 ease-out ${
        active ? 'text-off-white' : 'text-ink/80 hover:text-ink'
      }`}
    >
      {active && (
        <motion.span
          layoutId={`filing-${group}`}
          style={{ borderRadius: 4 }}
          className="absolute inset-0 rounded-box bg-ink"
          transition={{ type: 'spring', duration: 0.3, bounce: 0.1 }}
        />
      )}
      {!active && <span className="absolute inset-0 rounded-box border border-black/[0.08]" aria-hidden />}
      <span className="relative">{label}</span>
    </button>
  );
}

function CollectionSearch({
  collections,
  exclude,
  ignoreRef,
  onClose,
  onPick,
  onCreated,
}: {
  collections: LibraryCollection[];
  exclude: string[];
  ignoreRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  onPick: (c: LibraryCollection) => void;
  onCreated: (c: LibraryCollection) => void;
}) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const options = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return collections
      .filter((c) => !exclude.includes(c.id))
      .filter((c) => !needle || c.name.toLowerCase().includes(needle))
      .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'theme' ? -1 : 1));
  }, [collections, exclude, q]);
  const exact = collections.some((c) => c.name.toLowerCase() === q.trim().toLowerCase());
  const canCreate = q.trim().length > 1 && !exact;
  const total = options.length + (canCreate ? 1 : 0);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!wrapRef.current?.contains(t) && !ignoreRef.current?.contains(t)) closeRef.current();
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [ignoreRef]);

  useEffect(() => setActive(0), [q]);

  async function choose(i: number) {
    if (i < options.length) {
      onPick(options[i]);
      setQ('');
      inputRef.current?.focus();
      return;
    }
    if (!canCreate) return;
    setBusy(true);
    setError(null);
    try {
      onCreated(await createCollection(q.trim()));
      setQ('');
      inputRef.current?.focus();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create');
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.div
      ref={wrapRef}
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: DURATION.fast, ease: EASE_OUT }}
      className="overflow-hidden"
    >
      <div className="rounded-[6px] border border-hairline bg-off-white p-1">
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, total - 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              choose(active);
            }
          }}
          placeholder="Find or create a collection…"
          spellCheck={false}
          className="w-full h-7 px-1.5 bg-transparent placeholder:text-muted focus:outline-none"
        />
        <div className="max-h-44 overflow-y-auto">
          {options.map((c, i) => (
            <button
              key={c.id}
              type="button"
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(i)}
              className={`w-full h-7 px-1.5 rounded-box flex items-center justify-between gap-2 text-left ${
                active === i ? 'bg-off-white-dark' : ''
              }`}
            >
              <span className="truncate">{c.name}</span>
              {c.shared ? (
                <span className="flex shrink-0 items-center gap-1.5 text-muted" title="Anyone with its link will see this item">
                  <span aria-hidden className="h-[7px] w-[7px] rounded-full bg-green-500" />
                  Shared
                </span>
              ) : (
                c.kind === 'project' && <span className="text-muted">Project</span>
              )}
            </button>
          ))}
          {canCreate && (
            <button
              type="button"
              onMouseEnter={() => setActive(options.length)}
              onClick={() => choose(options.length)}
              disabled={busy}
              className={`w-full h-7 px-1.5 rounded-box text-left truncate ${active === options.length ? 'bg-off-white-dark' : ''}`}
            >
              {busy ? 'Creating…' : `Create “${q.trim()}”`}
            </button>
          )}
          {total === 0 && <p className="h-7 px-1.5 flex items-center text-muted">No more collections</p>}
        </div>
        {error && <p className="px-1.5 pb-1 text-ink">{error}</p>}
      </div>
    </motion.div>
  );
}
