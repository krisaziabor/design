'use client';

/* ─────────────────────────────────────────────────────────
 * ELEMENT VIEW
 *
 * One view of a library item: media on the left, details on the right.
 *   overlay  the large card over the Library grid
 *   page     /elements/[id]
 * Built from the item the grid already has, so it opens instantly;
 * only the notes load on demand.
 * ───────────────────────────────────────────────────────── */

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, Reorder } from 'motion/react';
import { toast } from '@/app/components/shell/toast';
import type { LibraryItem } from '@/app/lib/library-types';
import { Field } from '@/app/components/library/FilingEditor';
import Menu from '@/app/components/shell/Menu';
import { useDialogs } from '@/app/components/shell/Dialog';
import { copyImageAsPng } from '@/app/lib/copy-image';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { hostOf, type RelatedGroup } from '@/app/lib/related';
import { creatorLabel, handleFromProfileUrl, sanitizeCreator, type Creator } from '@/app/lib/creator';
import { useRouter } from 'next/navigation';
import { AnnotationLayer, NotesPanel, useAnnotate } from './Annotations';
import { formatOf, Media, Zoom } from './ElementMedia';
import { LeapIcon } from '@/app/components/shell/LeapIcon';
import ShareDialog from './ShareDialog';

export { hostOf, relatedFor, type RelatedGroup } from '@/app/lib/related';
export { usePreloadStills } from './ElementMedia';

export type ElementVariant = 'overlay' | 'page';
export type ElementPosition = { index: number; total: number; label: string | null };

export const NOTE_INPUT_ID = 'element-note-input';
/** The toolbar's Go further button, so `f` can press it from the page's key handler. */
export const GO_FURTHER_ID = 'element-go-further';

// ── Helpers ────────────────────────────────────────────────

function formatDate(iso: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

// ── View ───────────────────────────────────────────────────

export default function ElementView({
  item,
  variant,
  position,
  onPrev,
  onNext,
  onClose,
  fullPageHref,
  filing,
  related,
  onOpenRelated,
  hrefFor,
  leading,
  onDeleted,
  pin,
  labels,
  onFindColor,
  stack,
}: {
  item: LibraryItem;
  /** The other items saved from the same source (a post's other images), this one included. */
  stack?: { items: LibraryItem[]; onOpen?: (id: string) => void; onArrange?: (ids: string[]) => void } | null;
  variant: ElementVariant;
  position?: ElementPosition | null;
  onPrev?: (() => void) | null;
  onNext?: (() => void) | null;
  onClose?: () => void;
  fullPageHref?: string;
  /** Title + Type/Collections editor (ItemFiling). */
  filing: React.ReactNode;
  related: RelatedGroup[];
  onOpenRelated?: (id: string) => void;
  /** Page variant: related items are links rather than in-place swaps. */
  hrefFor?: (id: string) => string;
  /** Extra control at the start of the toolbar (the page's sidebar button). */
  leading?: React.ReactNode;
  /** Called once the item is deleted; the parent moves on (next item, back to the grid). */
  onDeleted?: (id: string) => void;
  /** Pin to the top of the Library (the ··· menu). */
  pin?: { pinned: boolean; toggle: () => void };
  /** The item's Type and Collection names, for notes copied as prompts. */
  labels?: { type: string | null; collections: string[]; /** Those with a link that's on. */ sharedIn?: string[] };
  /** A note's color was clicked: show items in that color. Defaults to the Library search. */
  onFindColor?: (hex: string) => void;
}) {
  const [zoom, setZoom] = useState(false);
  const [sharing, setSharing] = useState(false);
  const annotate = useAnnotate(item);
  const router = useRouter();
  const findColor = onFindColor ?? ((hex: string) => router.push(`/?q=${encodeURIComponent(`color:${hex}`)}`));
  const { confirm, dialog } = useDialogs();

  const remove = onDeleted
    ? async () => {
        const ok = await confirm({
          title: `Delete “${item.title}”?`,
          body: 'It leaves the library for good, along with its notes. This can’t be undone.',
          confirmLabel: 'Delete',
          destructive: true,
        });
        if (!ok) return;
        const res = await fetch(`/api/items/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          toast.error(j.error ?? 'Couldn’t delete');
          return;
        }
        toast('Deleted');
        onDeleted(item.id);
      }
    : undefined;
  // What the menu says straight after a change, until the page's own data catches up.
  const [signIn, setSignIn] = useState(item.onSignIn);
  useEffect(() => setSignIn(item.onSignIn), [item.id, item.onSignIn]);
  const toggleSignIn = async () => {
    const show = !signIn;
    if (show) {
      const ok = await confirm({
        title: 'Show it on the sign-in page?',
        body: 'Anyone who opens the sign-in page will see its picture (or the video, playing silently), without its title, notes or source.',
        confirmLabel: 'Show it',
      });
      if (!ok) return;
    }
    const res = await fetch('/api/signin-designs', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, show }),
    }).catch(() => null);
    if (!res?.ok) {
      const j = await res?.json().catch(() => ({}));
      toast.error(j?.error ?? 'Couldn’t change the sign-in page');
      return;
    }
    setSignIn(show);
    router.refresh();
    toast.success(show ? 'On the sign-in page' : 'Off the sign-in page', {
      action: { label: 'Arrange', onClick: () => router.push('/signin/arrange') },
    });
  };

  useEffect(() => {
    setZoom(false);
    setSharing(false);
  }, [item.id]);

  const info = (
    <div className="flex flex-col gap-8 px-5 pb-10 pt-5">
      <div className="flex flex-col gap-2.5">
        {filing}
        <Properties item={item} />
      </div>
      {item.claudeNote && <ClaudeNote text={item.claudeNote} />}
      <NotesPanel
        a={annotate}
        inputId={NOTE_INPUT_ID}
        sharedIn={labels?.sharedIn}
        context={{
          id: item.id,
          title: item.title,
          type: labels?.type ?? null,
          collections: labels?.collections ?? [],
          source: item.url,
          isVideo: Boolean(item.video),
        }}
        onFindColor={findColor}
        confirm={confirm}
      />
      {related.length > 0 && <Related groups={related} onOpen={onOpenRelated} hrefFor={hrefFor} cols={3} />}
    </div>
  );

  const media = (
    <motion.div
      key={item.id}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: DURATION.fast, ease: EASE_OUT }}
      className={`flex h-full w-full items-center justify-center p-4 md:p-8 ${stack && stack.items.length > 1 ? 'pb-20 md:pb-24' : ''}`}
    >
      <Media
        item={item}
        onZoom={() => setZoom(true)}
        overlay={annotate.canAnnotate ? <AnnotationLayer a={annotate} /> : null}
        mediaRef={annotate.setMediaEl}
        annotating={Boolean(annotate.tool)}
        clip={annotate.clip}
      />
    </motion.div>
  );

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-off-white text-[14px] leading-[1.4] text-ink">
      <Toolbar
        item={item}
        position={position}
        onPrev={onPrev}
        onNext={onNext}
        onClose={onClose}
        fullPageHref={fullPageHref}
        leading={leading}
        page={variant === 'page'}
        onDelete={remove}
        onShare={() => setSharing(true)}
        signIn={item.image ? { shown: signIn, toggle: toggleSignIn } : undefined}
        // It starts from a picture, so an item without one needs an area marked first.
        onFurther={item.image || annotate.draft.region ? annotate.goFurther : undefined}
        marked={Boolean(annotate.draft.region)}
        pin={pin}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
        <div className="relative h-[55vh] min-w-0 shrink-0 md:h-auto md:min-h-0 md:flex-1 md:shrink">
          {media}
          {stack && stack.items.length > 1 && <StackStrip items={stack.items} currentId={item.id} onOpen={stack.onOpen} onArrange={stack.onArrange} hrefFor={hrefFor} />}
        </div>
        <aside className="w-full shrink-0 border-t border-hairline md:min-h-0 md:w-[380px] md:overflow-y-auto md:border-l md:border-t-0">
          {info}
        </aside>
      </div>
      <Zoom item={zoom ? item : null} onClose={() => setZoom(false)} />
      <ShareDialog item={{ kind: 'item', id: item.id, title: item.title }} open={sharing} onClose={() => setSharing(false)} />
      {dialog}
    </div>
  );
}

// ── Toolbar ────────────────────────────────────────────────

const quiet =
  'flex h-7 min-w-7 items-center justify-center gap-1.5 rounded-box px-1.5 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink disabled:pointer-events-none disabled:opacity-35';

function Toolbar({
  item,
  position,
  onPrev,
  onNext,
  onClose,
  fullPageHref,
  leading,
  page,
  onDelete,
  onShare,
  signIn,
  onFurther,
  marked,
  pin,
}: {
  item: LibraryItem;
  position?: ElementPosition | null;
  onPrev?: (() => void) | null;
  onNext?: (() => void) | null;
  onClose?: () => void;
  fullPageHref?: string;
  leading?: React.ReactNode;
  page: boolean;
  onDelete?: () => void;
  /** Make a one-time link to this item. */
  onShare?: () => void;
  /** Show its picture on the public sign-in page, or take it off. */
  signIn?: { shown: boolean; toggle: () => void };
  /** Open the research composer with this item, or the area marked on it. */
  onFurther?: () => void;
  marked?: boolean;
  pin?: { pinned: boolean; toggle: () => void };
}) {
  const canCopy = Boolean(item.image || item.thumb) && item.kind !== 'pdf';
  const copy = () =>
    toast.promise(copyImageAsPng(item), {
      loading: 'Copying image…',
      success: 'Image copied as PNG',
      error: (e: unknown) => (e instanceof Error ? e.message : 'Couldn’t copy image'),
    });

  return (
    <div className={`flex ${page ? 'h-14 px-4 md:px-5' : 'h-12 px-2.5'} shrink-0 items-center gap-1 border-b border-hairline`}>
      {leading}
      {(onPrev !== undefined || onNext !== undefined) && (
        <>
          <button type="button" className={quiet} onClick={onPrev ?? undefined} disabled={!onPrev} aria-label="Previous item" title="Previous  k">
            <Chevron dir="up" />
          </button>
          <button type="button" className={quiet} onClick={onNext ?? undefined} disabled={!onNext} aria-label="Next item" title="Next  j">
            <Chevron dir="down" />
          </button>
        </>
      )}
      {position && position.total > 0 && (
        <span className="ml-1 min-w-0 truncate text-muted" aria-live="polite">
          <span className="tabular-nums">
            {position.index + 1} of {position.total.toLocaleString()}
          </span>
          {position.label && <span> · {position.label}</span>}
        </span>
      )}
      <span className="flex-1" />
      {onFurther && (
        <button
          id={GO_FURTHER_ID}
          type="button"
          className={quiet}
          onClick={onFurther}
          title={`Go further from this ${marked ? 'area' : 'item'}  f`}
          aria-label={`Go further from this ${marked ? 'area' : 'item'}`}
        >
          <LeapIcon size={14} />
        </button>
      )}
      {canCopy && (
        <button type="button" className={quiet} onClick={copy} title="Copy image as PNG  c" aria-label="Copy image as PNG">
          <CopyIcon />
        </button>
      )}
      {item.url && (
        <a href={item.url} target="_blank" rel="noopener noreferrer" className={quiet} title="Open source  o" aria-label="Open source">
          <ArrowOut />
        </a>
      )}
      {fullPageHref && (
        <Link href={fullPageHref} className={quiet} title="Full page  ↵" aria-label="Open full page">
          <ExpandIcon />
        </Link>
      )}
      {(onDelete || pin || onShare) && (
        <Menu
          label="More actions"
          triggerClassName={quiet}
          trigger={<MoreIcon />}
          items={[
            ...(pin ? [{ label: pin.pinned ? 'Unpin' : 'Pin to top', onSelect: pin.toggle }] : []),
            ...(onShare ? [{ label: 'Share…', onSelect: onShare }] : []),
            ...(signIn ? [{ label: signIn.shown ? 'Take off sign-in page' : 'Show on sign-in page…', onSelect: signIn.toggle }] : []),
            ...(onDelete ? [{ kind: 'divider' as const }, { label: 'Delete…', onSelect: onDelete }] : []),
          ]}
        />
      )}
      {onClose && (
        <button type="button" className={quiet} onClick={onClose} title="Close  esc" aria-label="Close">
          <CloseIcon />
        </button>
      )}
    </div>
  );
}

// ── Details ────────────────────────────────────────────────

function Properties({ item }: { item: LibraryItem }) {
  const host = hostOf(item.url);
  return (
    <>
      {/* While the filing above is being edited, its own Source field stands in for this one. */}
      {item.url && (
        <div className="[section[data-editing]~&]:hidden">
          <Field label="Source">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex min-w-0 items-baseline gap-1 leading-6 text-ink"
              title={item.url}
            >
              <span className="truncate underline decoration-black/15 underline-offset-[3px] transition-colors duration-150 ease-out group-hover:decoration-black/45">
                {host ?? item.url}
              </span>
              <span className="text-muted transition-colors duration-150 ease-out group-hover:text-ink" aria-hidden>
                ↗
              </span>
            </a>
          </Field>
        </div>
      )}
      <CreatorField item={item} />
      <Field label="Added">
        <span className="leading-6">{formatDate(item.dateAdded)}</span>
      </Field>
      <Field label="Format">
        <span className="leading-6">{formatOf(item)}</span>
      </Field>
      {item.caption && item.caption !== item.title && (
        <Field label="Caption">
          <span className="leading-6">{item.caption}</span>
        </Field>
      )}
    </>
  );
}

/** Who made it. Filled in from the link when saved; click to correct or add one. */
function CreatorField({ item }: { item: LibraryItem }) {
  const router = useRouter();
  const { form, dialog } = useDialogs();
  const [creator, setCreator] = useState<Creator | null>(item.creator);
  useEffect(() => setCreator(item.creator), [item.creator]);

  async function edit() {
    const values = await form({
      title: creator ? 'Edit creator' : 'Add creator',
      fields: [
        { name: 'name', label: 'Name', value: creator?.name ?? '', placeholder: 'Who made it' },
        { name: 'handle', label: 'Handle', value: creator?.handle ?? '', placeholder: '@handle' },
        { name: 'url', label: 'Profile link', value: creator?.url ?? '', placeholder: 'https://…', hint: 'Leave everything empty to remove the creator.' },
      ],
    });
    if (!values) return;
    const url = values.url?.trim() || null;
    const next = sanitizeCreator({ name: values.name, handle: values.handle || (url ? handleFromProfileUrl(url) : null), url });
    const before = creator;
    setCreator(next);
    try {
      const res = await fetch(`/api/items/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ creator: next }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not save');
      router.refresh();
    } catch (e) {
      setCreator(before);
      toast.error(e instanceof Error ? e.message : 'Could not save');
    }
  }

  return (
    <>
      <Field label="Creator">
        <span className="group/creator flex min-w-0 items-baseline gap-2 leading-6">
          {creator ? (
            creator.url ? (
              <a
                href={creator.url}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-ink underline decoration-black/15 underline-offset-[3px] transition-colors duration-150 ease-out hover:decoration-black/45"
              >
                {creatorLabel(creator)}
              </a>
            ) : (
              <span className="truncate text-ink">{creatorLabel(creator)}</span>
            )
          ) : null}
          <button
            type="button"
            onClick={edit}
            className={`shrink-0 text-muted transition-[color,opacity] duration-150 ease-out hover:text-ink ${
              creator ? 'can-hover:opacity-0 focus-visible:opacity-100 group-hover/creator:opacity-100' : ''
            }`}
          >
            {creator ? 'Edit' : 'Add'}
          </button>
        </span>
      </Field>
      {dialog}
    </>
  );
}

/** What Claude wrote when the item was added; read-only, kept apart from your own notes. */
function ClaudeNote({ text }: { text: string }) {
  return (
    <section className="flex flex-col gap-2">
      <p className="text-muted">From Claude</p>
      <p className="whitespace-pre-line rounded-box bg-black/[0.03] px-2.5 py-2 leading-[1.5] text-ink">{text}</p>
    </section>
  );
}

function Related({
  groups,
  onOpen,
  hrefFor,
  cols,
}: {
  groups: RelatedGroup[];
  onOpen?: (id: string) => void;
  hrefFor?: (id: string) => string;
  cols: number;
}) {
  return (
    <div className="flex flex-col gap-6">
      {groups.map((g) => (
        <section key={g.key} className="flex flex-col gap-2">
          <p className="truncate text-muted">{g.label}</p>
          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {g.items.map((it) => {
              const cls =
                'group relative block aspect-square overflow-hidden rounded-tile bg-well shadow-[0_0_0_1px_rgba(0,0,0,0.05)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40';
              const img = (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={it.thumb!}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover transition-opacity duration-150 ease-out group-hover:opacity-85"
                />
              );
              return hrefFor ? (
                <Link key={it.id} href={hrefFor(it.id)} className={cls} title={it.title}>
                  {img}
                </Link>
              ) : (
                <button key={it.id} type="button" onClick={() => onOpen?.(it.id)} className={cls} title={it.title}>
                  {img}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

/**
 * The items saved from this one's source, in the stack's order. Drag a thumbnail to
 * rearrange them; the first is the cover the grid shows.
 */
function StackStrip({
  items,
  currentId,
  onOpen,
  hrefFor,
  onArrange,
}: {
  items: LibraryItem[];
  currentId: string;
  onOpen?: (id: string) => void;
  hrefFor?: (id: string) => string;
  /** Save a new order (every id, cover first). Without it the strip only navigates. */
  onArrange?: (ids: string[]) => void;
}) {
  const given = items.map((it) => it.id).join(' ');
  const [order, setOrder] = useState(() => items.map((it) => it.id));
  useEffect(() => setOrder(given.split(' ')), [given]);
  const byId = new Map(items.map((it) => [it.id, it]));
  const dragged = useRef(false);
  const orderRef = useRef(order);
  orderRef.current = order;

  const commit = (next: string[]) => {
    if (next.join(' ') !== given) onArrange?.(next);
  };
  const at = order.indexOf(currentId);

  return (
    <nav aria-label="From the same source" className="absolute inset-x-0 bottom-3 flex flex-col items-center gap-1.5 px-4 md:bottom-5">
      <Reorder.Group
        as="div"
        axis="x"
        values={order}
        onReorder={setOrder}
        className="flex max-w-full gap-1.5 overflow-x-auto p-0.5"
      >
        {order.map((id, i) => {
          const it = byId.get(id);
          if (!it) return null;
          const on = id === currentId;
          const cls = `relative block h-11 w-11 overflow-hidden rounded-[6px] bg-well outline-none transition-[opacity,box-shadow] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ink/40 ${
            on ? 'shadow-[0_0_0_1.5px_rgb(var(--ink))]' : 'opacity-60 shadow-[0_0_0_1px_rgba(0,0,0,0.06)] hover:opacity-100'
          } ${onArrange ? 'cursor-grab active:cursor-grabbing' : ''}`;
          const inner = it.thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={it.thumb} alt="" loading="lazy" draggable={false} className="pointer-events-none h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-[11px] text-muted">{i + 1}</span>
          );
          const label = `${i + 1} of ${order.length}${i === 0 ? ' (cover)' : ''}: ${it.title}`;
          // A drag that ends over a thumbnail isn't a click on it.
          const guard = (e: React.MouseEvent) => {
            if (dragged.current) {
              e.preventDefault();
              dragged.current = false;
              return true;
            }
            return false;
          };
          return (
            <Reorder.Item
              key={id}
              value={id}
              as="div"
              drag={onArrange ? 'x' : false}
              dragListener={Boolean(onArrange)}
              onDragStart={() => {
                dragged.current = true;
              }}
              onDragEnd={() => {
                commit(orderRef.current);
                // Let the click that follows the drop see the flag, then clear it.
                window.setTimeout(() => (dragged.current = false), 0);
              }}
              className="shrink-0"
              whileDrag={{ scale: 1.08, zIndex: 1 }}
            >
              {hrefFor ? (
                <Link
                  href={hrefFor(id)}
                  draggable={false}
                  onClick={(e) => guard(e)}
                  className={cls}
                  aria-label={label}
                  aria-current={on ? 'true' : undefined}
                  title={label}
                >
                  {inner}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={(e) => !guard(e) && onOpen?.(id)}
                  className={cls}
                  aria-label={label}
                  aria-current={on ? 'true' : undefined}
                  title={label}
                >
                  {inner}
                </button>
              )}
            </Reorder.Item>
          );
        })}
      </Reorder.Group>
      <p className="flex items-baseline gap-2 tabular-nums text-muted">
        <span title={onArrange ? 'Drag to rearrange. The first is the cover.' : undefined}>
          {at + 1} of {order.length} from this source
        </span>
        {onArrange && at > 0 && (
          <button
            type="button"
            onClick={() => commit([currentId, ...order.filter((x) => x !== currentId)])}
            className="text-muted underline decoration-black/20 underline-offset-2 transition-colors duration-150 ease-out hover:text-ink"
          >
            Make cover
          </button>
        )}
      </p>
    </nav>
  );
}

// ── Icons ──────────────────────────────────────────────────

function Chevron({ dir }: { dir: 'up' | 'down' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden style={{ transform: dir === 'up' ? 'rotate(180deg)' : undefined }}>
      <path d="M3.5 5.5 7 9l3.5-3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <rect x="4.5" y="4.5" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M9.5 2.5h-6a1 1 0 0 0-1 1v6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function ArrowOut() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path d="M5 3.5h5.5V9M10.5 3.5 3.5 10.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ExpandIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path d="M8.5 2.5h3v3M5.5 11.5h-3v-3M11.5 2.5 8 6M2.5 11.5 6 8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
      <circle cx="3" cy="7" r="1.1" />
      <circle cx="7" cy="7" r="1.1" />
      <circle cx="11" cy="7" r="1.1" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}
