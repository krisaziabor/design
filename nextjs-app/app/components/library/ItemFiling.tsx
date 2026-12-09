'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from '@/app/components/shell/toast';
import type { LibraryCollection, LibraryItem, LibraryTypeDef } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import FilingEditor, { Field, type Filing } from './FilingEditor';

type Status = 'idle' | 'saving' | 'saved' | 'error';

function isTyping(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return Boolean(t?.closest?.('input, textarea, select, [contenteditable="true"]'));
}

/**
 * An item's title, Type and Collections in the detail view. Read-only until you press
 * Edit (or `e`); then the editor saves on each change. Done or Esc leaves editing.
 */
export default function ItemFiling({
  item,
  types,
  collections,
  onCollectionCreated,
  onSaved,
}: {
  item: LibraryItem;
  types: LibraryTypeDef[];
  collections: LibraryCollection[];
  onCollectionCreated: (c: LibraryCollection) => void;
  onSaved: (movedToResources: boolean) => void;
}) {
  const [filing, setFiling] = useState<Filing>(() => fromItem(item));
  const [title, setTitle] = useState(item.title);
  const [url, setUrl] = useState(item.url ?? '');
  /** More links: what's saved, and the rows being edited (always ending in an empty one). */
  const [savedLinks, setSavedLinks] = useState<string[]>(item.links);
  const [links, setLinks] = useState<string[]>([...item.links, '']);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const savedTimer = useRef<number>();
  const [editing, setEditing] = useState(false);

  // Reset when moving to another item.
  useEffect(() => {
    setEditing(false);
    setFiling(fromItem(item));
    setTitle(item.title);
    setUrl(item.url ?? '');
    setSavedLinks(item.links);
    setLinks([...item.links, '']);
    setStatus('idle');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);

  // `e` starts editing; Esc (before anything else hears it) stops.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (editing && e.key === 'Escape' && !isTyping(e.target)) {
        e.preventDefault();
        e.stopPropagation();
        setEditing(false);
      } else if (!editing && e.key === 'e' && !isTyping(e.target)) {
        e.preventDefault();
        e.stopPropagation();
        setEditing(true);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [editing]);

  async function save(body: Record<string, unknown>, movedToResources = false): Promise<Record<string, any> | null> {
    setStatus('saving');
    setError(null);
    window.clearTimeout(savedTimer.current);
    try {
      const res = await fetch(`/api/items/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not save');
      setStatus('saved');
      savedTimer.current = window.setTimeout(() => setStatus('idle'), 1400);
      onSaved(movedToResources);
      return json;
    } catch (e) {
      setStatus('error');
      setError(e instanceof Error ? e.message : 'Could not save');
      return null;
    }
  }

  async function commitUrl() {
    const next = url.trim();
    if (next === (item.url ?? '')) return;
    if (next) setStatus('saving');
    const json = await save({ url: next });
    if (!json) return;
    if (json.url) setUrl(json.url);
    const found = json.metadata?.title?.trim() as string | undefined;
    if (found && found !== title) {
      toast(`Found “${found}”`, {
        description: json.metadata.siteName ?? undefined,
        action: {
          label: 'Use as title',
          onClick: () => {
            setTitle(found);
            save({ title: found });
          },
        },
      });
    } else if (next && !json.metadata) {
      toast('Link saved. The page didn’t share any details.');
    }
  }

  function editLink(i: number, value: string) {
    setLinks((list) => {
      const next = list.map((l, j) => (j === i ? value : l));
      // Keep one empty row at the end to type the next link into.
      if (next[next.length - 1].trim()) next.push('');
      return next;
    });
  }

  async function commitLinks(list = links) {
    const next = list.map((l) => l.trim()).filter(Boolean);
    if (next.join('\n') === savedLinks.join('\n')) return;
    const json = await save({ links: next });
    if (!json) return;
    const saved: string[] = json.links ?? next;
    setSavedLinks(saved);
    setLinks([...saved, '']);
  }

  function change(next: Filing) {
    const prev = filing;
    setFiling(next);
    const body: Record<string, unknown> = {};
    if (next.section !== prev.section) body.section = next.section;
    if (next.section === 'library' && next.typeId !== prev.typeId) body.typeId = next.typeId;
    if (next.section === 'resources') {
      if (!next.resourceGroup) return; // wait for a group
      if (next.resourceGroup !== prev.resourceGroup || next.section !== prev.section) body.resourceGroup = next.resourceGroup;
    }
    if (next.collectionIds.join() !== prev.collectionIds.join()) body.collectionIds = next.collectionIds;
    if (Object.keys(body).length) save(body, next.section === 'resources' && prev.section !== 'resources');
  }

  function commitTitle() {
    const t = title.trim();
    if (!t || t === item.title) {
      setTitle(item.title);
      return;
    }
    save({ title: t });
  }

  const statusNode = (
    <AnimatePresence mode="popLayout" initial={false}>
      {status !== 'idle' && (
        <motion.span
          key={status}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          className={`shrink-0 ${status === 'error' ? 'text-ink' : 'text-muted'}`}
        >
          {status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : error}
        </motion.span>
      )}
    </AnimatePresence>
  );

  const typeName = types.find((t) => t.id === filing.typeId)?.name ?? null;
  const inCollections = filing.collectionIds
    .map((id) => collections.find((c) => c.id === id))
    .filter((c): c is LibraryCollection => Boolean(c));
  const none = <span className="leading-6 text-black/30">None</span>;

  return (
    <section data-editing={editing || undefined} className="flex flex-col gap-4 text-[14px] leading-[1.4] text-ink">
      <div className="flex items-start gap-3">
        {editing ? (
          <textarea
            value={title}
            rows={1}
            autoFocus
            onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                e.preventDefault();
                (e.target as HTMLTextAreaElement).blur();
              }
              if (e.key === 'Escape') {
                setTitle(item.title);
                requestAnimationFrame(() => (e.target as HTMLTextAreaElement).blur());
              }
            }}
            aria-label="Title"
            spellCheck={false}
            className="-mx-1.5 min-w-0 flex-1 resize-none rounded-[4px] bg-black/[0.035] px-1.5 py-0.5 font-content text-[16px] leading-[1.35] text-ink transition-colors duration-150 ease-out [field-sizing:content] hover:bg-black/[0.05] focus:bg-black/[0.05] focus:outline-none"
          />
        ) : (
          <h2 className="min-w-0 flex-1 py-0.5 font-content text-[16px] leading-[1.35]">{title}</h2>
        )}
        <span className="flex shrink-0 items-center gap-2 pt-0.5">
          {statusNode}
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            aria-pressed={editing}
            title={editing ? 'Done  esc' : 'Edit  e'}
            className={`h-6 rounded-box px-1.5 transition-colors duration-150 ease-out ${
              editing ? 'bg-ink text-off-white hover:bg-ink/90' : 'text-muted hover:bg-black/[0.04] hover:text-ink'
            }`}
          >
            {editing ? 'Done' : 'Edit'}
          </button>
        </span>
      </div>
      {/* One at a time: the read view and the editor never overlap mid-switch. */}
      <AnimatePresence mode="wait" initial={false}>
        {editing ? (
          <motion.div
            key="edit"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.07 } }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          >
            <FilingEditor
              idPrefix={`item-${item.id}`}
              value={filing}
              onChange={change}
              types={types}
              collections={collections}
              onCollectionCreated={onCollectionCreated}
              rows
            />
            <div className="mt-2.5">
              <Field label="Source" tall>
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onBlur={commitUrl}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      (e.target as HTMLInputElement).blur();
                    }
                    if (e.key === 'Escape') {
                      setUrl(item.url ?? '');
                      requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
                    }
                  }}
                  type="url"
                  inputMode="url"
                  placeholder="Paste a link"
                  aria-label="Source link"
                  spellCheck={false}
                  className="h-7 w-full min-w-0 rounded-[4px] bg-black/[0.035] px-1.5 text-ink transition-colors duration-150 ease-out placeholder:text-black/30 hover:bg-black/[0.05] focus:bg-black/[0.05] focus:outline-none"
                />
              </Field>
            </div>
            <div className="mt-2.5">
              <Field label="Links" tall>
                <span className="flex w-full min-w-0 flex-col gap-1">
                  {links.map((l, i) => {
                    const last = i === links.length - 1;
                    return (
                      <span key={i} className="group/link relative flex min-w-0 items-center">
                        <input
                          value={l}
                          onChange={(e) => editLink(i, e.target.value)}
                          // Saving skips itself when nothing changed, so leaving any row can save.
                          onBlur={() => commitLinks()}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              (e.target as HTMLInputElement).blur();
                            }
                            if (e.key === 'Escape') {
                              setLinks([...savedLinks, '']);
                              requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
                            }
                          }}
                          data-links
                          type="url"
                          inputMode="url"
                          placeholder={last ? (links.length > 1 ? 'Add another link' : 'Add a link: a case study, the designer’s site') : ''}
                          aria-label={last ? 'Add a link' : `Link ${i + 1}`}
                          spellCheck={false}
                          className="h-7 w-full min-w-0 rounded-[4px] bg-black/[0.035] px-1.5 pr-7 text-ink transition-colors duration-150 ease-out placeholder:text-black/30 hover:bg-black/[0.05] focus:bg-black/[0.05] focus:outline-none"
                        />
                        {!last && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = links.filter((_, j) => j !== i);
                              setLinks(next);
                              commitLinks(next);
                            }}
                            aria-label={`Remove link ${i + 1}`}
                            title="Remove"
                            className="absolute right-0.5 flex h-6 w-6 items-center justify-center rounded-[3px] text-muted opacity-0 transition-opacity duration-150 ease-out hover:text-ink focus-visible:opacity-100 group-hover/link:opacity-100"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    );
                  })}
                </span>
              </Field>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="read"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.07 } }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            className="flex flex-col gap-2.5"
          >
            <Field label="Section">
              <span className="leading-6">{filing.section === 'resources' ? 'Resources' : 'Library'}</span>
            </Field>
            <Field label={filing.section === 'resources' ? 'Group' : 'Type'}>
              {filing.section === 'resources' ? (
                filing.resourceGroup ? <span className="leading-6">{filing.resourceGroup}</span> : none
              ) : typeName ? (
                <span className="leading-6">{typeName}</span>
              ) : (
                none
              )}
            </Field>
            <Field label="Collections">
              {inCollections.length ? (
                <span className="flex flex-wrap gap-1">
                  {inCollections.map((c) => (
                    <span key={c.id} className="h-6 whitespace-nowrap rounded-box bg-black/[0.04] px-1.5 leading-6">
                      {c.name}
                    </span>
                  ))}
                </span>
              ) : (
                none
              )}
            </Field>
            {savedLinks.length > 0 && (
              <Field label="Links">
                <span className="flex min-w-0 flex-col">
                  {savedLinks.map((l) => (
                    <a
                      key={l}
                      href={l}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={l}
                      className="truncate leading-6 text-ink underline decoration-black/20 underline-offset-2 transition-colors duration-150 ease-out hover:decoration-black/60"
                    >
                      {linkLabel(l)} <span className="text-muted no-underline">↗</span>
                    </a>
                  ))}
                </span>
              </Field>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/** host + path, short: "thu-le.com/work/kanon". */
function linkLabel(url: string) {
  try {
    const u = new URL(url);
    const path = u.pathname.replace(/\/$/, '');
    const s = u.hostname.replace(/^www\./, '') + path;
    return s.length > 48 ? `${s.slice(0, 47)}…` : s;
  } catch {
    return url;
  }
}

function fromItem(item: LibraryItem): Filing {
  return {
    section: item.resourceGroup ? 'resources' : 'library',
    typeId: item.typeId,
    resourceGroup: item.resourceGroup,
    collectionIds: item.collectionIds,
  };
}
