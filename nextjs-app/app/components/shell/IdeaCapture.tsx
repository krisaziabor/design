'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import type { IdeaItem, IdeaKind } from '@/app/lib/ideas';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { DOCK_CARD, DOCK_MOTION, dockPill } from './dock';
import Switch, { usePersistentFlag } from './Switch';
import { toast } from './toast';

export const OPEN_IDEA_EVENT = 'library:open-idea';
/** Fired after an idea is saved, so /ideas can refresh. An edit carries { id, text, kind }. */
export const IDEA_SAVED_EVENT = 'library:idea-saved';
/** Fired when the card closes (saved or cancelled). */
export const IDEA_CARD_CLOSED_EVENT = 'library:idea-card-closed';

/** An idea to edit in the card. */
export type EditableIdea = { id: string; text: string; kind: IdeaKind; page: string | null; item: IdeaItem | null };

/** Open the idea card from anywhere (a button, a menu); pass an idea to edit it. */
export function openIdeaCapture(edit?: EditableIdea) {
  window.dispatchEvent(new CustomEvent(OPEN_IDEA_EVENT, { detail: edit ?? null }));
}

const KINDS: { value: IdeaKind; label: string }[] = [
  { value: 'feature', label: 'Feature' },
  { value: 'fix', label: 'Fix' },
  { value: 'polish', label: 'Polish' },
];

const PAGES: Record<string, string> = {
  '/research': 'Research',
  '/ideas': 'Ideas',
  '/signin/arrange': 'Sign-in page',
  '/dictionary': 'Dictionary',
  '/resources': 'Resources',
  '/changelog': 'Changelog',
  '/colophon': 'Colophon',
};

/** “Library”, “Research”, “Item page”… for a saved page path. */
function pageLabel(page: string) {
  const path = page.split(/[?#]/)[0];
  if (path === '/') return 'Library';
  if (path.startsWith('/elements/')) return 'Item page';
  return PAGES[`/${path.split('/')[1]}`] ?? path;
}

function isTyping(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return Boolean(t?.closest?.('input, textarea, select, [contenteditable="true"]'));
}

type Context = { item: IdeaItem | null; brief: string | null } | null;

/**
 * What the idea is saved with: the item the page shows, or the page itself. × leaves it
 * off (for an idea that has nothing to do with where you are); it can be put back.
 */
function ContextCard({ page, ctx, onRemove }: { page: string; ctx: Context; onRemove?: () => void }) {
  const item = ctx?.item;
  const meta = item ? [item.type, item.collections.join(', ')].filter(Boolean).join(' · ') : null;
  return (
    <div className="flex items-center gap-2.5 rounded-[7px] bg-off-white-dark/70 p-1.5 pr-2.5" title={`Saved with ${page}`}>
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[4px] bg-well text-muted">
        {item?.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.thumb} alt="" className="h-full w-full object-cover" />
        ) : (
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
            <rect x="2.5" y="1.5" width="9" height="11" rx="1.5" stroke="currentColor" />
            <path d="M4.5 5h5M4.5 7.5h5M4.5 10h3" stroke="currentColor" strokeLinecap="round" />
          </svg>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ink">{item?.title ?? ctx?.brief ?? pageLabel(page)}</span>
        <span className="block truncate text-muted">
          {ctx === null ? '…' : item ? meta || pageLabel(page) : ctx.brief ? 'Research brief' : page}
        </span>
      </span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label="Don’t save with this page"
          title="Don’t save with this page"
          className="-mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-box text-[15px] leading-none text-muted transition-colors duration-150 ease-out hover:bg-black/[0.05] hover:text-ink"
        >
          ×
        </button>
      )}
    </div>
  );
}

/**
 * Leave a note for later, from any page: `i` (or + New idea on /ideas) opens a card in the
 * bottom right, beside the research pill. It shows what the idea is saved with (the item
 * on screen, or the page) so it can be picked up on another computer from /ideas. Edit…
 * on /ideas opens the same card.
 */
export default function IdeaCapture() {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const [open, setOpen] = useState<{ page: string; edit: EditableIdea | null } | null>(null);
  const [text, setText] = useState('');
  const [kind, setKind] = useState<IdeaKind>('feature');
  const [ctx, setCtx] = useState<Context>(null);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);
  /** Save with the page it was written on (on by default; × on the card turns it off). */
  const [attach, setAttach] = useState(true);
  /** Stay open for the next idea after saving. */
  const [another, setAnother] = usePersistentFlag('library:idea-another');
  const input = useRef<HTMLTextAreaElement>(null);

  const current = useRef('');
  const qs = params.toString();
  current.current = `${pathname}${qs ? `?${qs}` : ''}`;

  useEffect(() => {
    const start = (edit: EditableIdea | null) => {
      setOpen({ page: edit ? edit.page ?? '' : current.current, edit });
      setText(edit?.text ?? '');
      setKind(edit?.kind ?? 'feature');
      setState('idle');
      setError(null);
      setAttach(true);
      setCtx(edit ? { item: edit.item, brief: null } : null);
      requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'i' || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      e.preventDefault();
      if (input.current) input.current.focus();
      else start(null);
    };
    const onOpen = (e: Event) => start(((e as CustomEvent).detail as EditableIdea | null) ?? null);
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_IDEA_EVENT, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_IDEA_EVENT, onOpen);
    };
  }, []);

  // Look up what the page shows (an item, a brief) to preview it.
  const page = open?.page ?? null;
  const lookup = Boolean(open && !open.edit);
  useEffect(() => {
    if (!page || !lookup) return;
    let live = true;
    fetch(`/api/ideas/context?page=${encodeURIComponent(page)}`)
      .then((r) => (r.ok ? r.json() : { item: null, brief: null }))
      .catch(() => ({ item: null, brief: null }))
      .then((j) => live && setCtx({ item: j.item ?? null, brief: j.brief ?? null }));
    return () => {
      live = false;
    };
  }, [page, lookup]);

  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [text, open]);

  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) window.dispatchEvent(new Event(IDEA_CARD_CLOSED_EVENT));
    wasOpen.current = Boolean(open);
  }, [open]);

  // Close a moment after saving.
  useEffect(() => {
    if (state !== 'saved') return;
    const t = window.setTimeout(() => setOpen(null), 1400);
    return () => window.clearTimeout(t);
  }, [state]);

  async function save() {
    if (!open || !text.trim() || state !== 'idle') return;
    setState('saving');
    setError(null);
    const editing = open.edit;
    const res = await fetch('/api/ideas', {
      method: editing ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editing ? { id: editing.id, text, kind } : { text, kind, ...(attach && open.page ? { page: open.page } : {}) }),
    }).catch(() => null);
    if (res?.ok && !editing && another) {
      // Ready for the next one: same kind and page, empty text.
      window.dispatchEvent(new CustomEvent(IDEA_SAVED_EVENT, { detail: null }));
      setText('');
      setState('idle');
      toast.success('Saved to Ideas', pathname.startsWith('/ideas') ? undefined : { action: { label: 'Open Ideas', onClick: () => router.push('/ideas') } });
      requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
    } else if (res?.ok) {
      setState('saved');
      window.dispatchEvent(new CustomEvent(IDEA_SAVED_EVENT, { detail: editing ? { id: editing.id, text: text.trim(), kind } : null }));
    } else {
      setState('idle');
      setError((await res?.json().catch(() => ({})))?.error ?? 'Couldn’t save the idea');
    }
  }

  if (pathname.startsWith('/signin')) return null;
  const editing = Boolean(open?.edit);
  return (
    <AnimatePresence>
      {open && (
        <motion.form
          key="idea"
          role="dialog"
          aria-label={editing ? 'Edit idea' : 'New idea'}
          className={`pointer-events-auto w-full p-3 text-[13px] leading-[1.45] sm:w-[380px] ${DOCK_CARD}`}
          {...DOCK_MOTION}
          transition={{ duration: DURATION.standard, ease: EASE_OUT }}
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setOpen(null);
            }
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="font-content italic text-muted">{editing ? 'Edit idea' : 'New idea'}</p>
            <span className="flex-1" />
            {!editing && state !== 'saved' && (
              <span className="mr-2">
                <Switch checked={another} onChange={setAnother} label="Add another" title="Keep this open after saving, for the next idea" />
              </span>
            )}
            <button
              type="button"
              onClick={() => setOpen(null)}
              aria-label="Cancel"
              title="Cancel  esc"
              className="-mr-1 px-1 text-[15px] leading-none text-muted transition-colors duration-150 ease-out hover:text-ink"
            >
              ×
            </button>
          </div>
          {open.page && (editing || attach) && (
            <ContextCard page={open.page} ctx={ctx} onRemove={editing ? undefined : () => setAttach(false)} />
          )}
          {open.page && !editing && !attach && (
            <button
              type="button"
              onClick={() => setAttach(true)}
              className="-ml-1 rounded-box px-1 py-0.5 text-muted transition-colors duration-150 ease-out hover:text-ink"
            >
              + Save with {ctx?.item?.title ? `“${ctx.item.title}”` : ctx?.brief ? 'this brief' : pageLabel(open.page)}
            </button>
          )}
          <AnimatePresence mode="wait" initial={false}>
            {state === 'saved' ? (
              <motion.div
                key="saved"
                className="flex items-center justify-between pb-0.5 pt-3"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: DURATION.fast, ease: EASE_OUT }}
              >
                <span className="flex items-center gap-2 text-ink">
                  <span aria-hidden className="h-[7px] w-[7px] rounded-full bg-green-500" />
                  {editing ? 'Saved' : 'Saved to Ideas'}
                </span>
                {!pathname.startsWith('/ideas') && (
                  <Link
                    href="/ideas"
                    onClick={() => setOpen(null)}
                    className="rounded-box px-1.5 py-0.5 text-muted transition-colors duration-150 ease-out hover:bg-off-white-dark hover:text-ink"
                  >
                    Open Ideas
                  </Link>
                )}
              </motion.div>
            ) : (
              <motion.div key="form" exit={{ opacity: 0 }} transition={{ duration: DURATION.fast }}>
                <textarea
                  ref={input}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      save();
                    }
                  }}
                  rows={2}
                  maxLength={4000}
                  placeholder="What should change, and why?"
                  aria-label="Idea"
                  className="mt-2 block w-full resize-none bg-transparent px-0.5 py-1 text-[14px] placeholder:text-muted focus:outline-none"
                />
                {error && <p className="px-0.5 text-red-600">{error}</p>}
                <div className="mt-1 flex items-center justify-between gap-3">
                  <div role="radiogroup" aria-label="Kind" className="-ml-1 flex items-center gap-0.5">
                    {KINDS.map((k) => (
                      <button
                        key={k.value}
                        type="button"
                        role="radio"
                        aria-checked={kind === k.value}
                        onClick={() => setKind(k.value)}
                        className={dockPill(kind === k.value)}
                      >
                        {k.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    disabled={!text.trim() || state !== 'idle'}
                    className="flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-ink px-3 text-off-white transition-opacity duration-150 ease-out hover:opacity-85 disabled:opacity-40"
                  >
                    {state === 'saving' ? 'Saving…' : 'Save'} <span className="opacity-60">↵</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.form>
      )}
    </AnimatePresence>
  );
}
