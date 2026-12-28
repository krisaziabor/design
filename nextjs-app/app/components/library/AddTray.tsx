'use client';

import { describeNew } from '@/app/components/looks/runner';
import { isTextOnlyPost, TEXT_ONLY_GROUP, type IngestVisual } from '@/app/lib/ingest/visuals';
import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useRouter } from 'next/navigation';
import Switch, { usePersistentFlag } from '@/app/components/shell/Switch';
import { toast } from '@/app/components/shell/toast';
import type { LibraryCollection, LibraryTypeDef } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import {
  ACCEPTED_TYPES,
  DIRECT_UPLOAD_LIMIT,
  looksLikeUrl,
  mediaKindOf,
  previewDataUrl,
  videoPoster,
} from '@/app/lib/ingest/client-media';
import FilingEditor, { EMPTY_FILING, type Filing } from './FilingEditor';

/* ─────────────────────────────────────────────────────────
 * ADD TRAY
 *
 *  Paste a link, drop or paste files. Each becomes a card that:
 *    reading  → link metadata is fetched (links only)
 *    filing   → Claude suggests a Type, Collections and a title
 *    ready    → you check or change the filing, then save
 *    saving   → upload + write to Sanity
 *    saved    → card settles and leaves; the grid refreshes
 *  Working cards wear a slow rotating border (from Kanon's add page).
 * ───────────────────────────────────────────────────────── */

type Stage = 'reading' | 'filing' | 'ready' | 'saving' | 'saved' | 'error';

type Meta = {
  url: string;
  host: string;
  source: string;
  title: string;
  description: string | null;
  siteName: string | null;
  author: string | null;
  creator: { name: string | null; handle: string | null; url: string | null } | null;
  imageUrl: string | null;
  videoUrl: string | null;
  reducedTo?: number | null;
  /** Every visual in the post; each becomes its own card and item. */
  media?: IngestVisual[];
  unread?: boolean;
};

type Entry = {
  id: string;
  stage: Stage;
  error: string | null;
  /** Shown while working, e.g. upload progress. */
  note: string | null;
  url: string | null;
  file: File | null;
  /** Local object URL or remote image for the card thumbnail. */
  preview: string | null;
  poster: Blob | null;
  kind: string;
  meta: Meta | null;
  title: string;
  host: string;
  filing: Filing;
  reason: string | null;
  /** Why the page gave nothing back (e.g. a site that only lets browsers in). */
  warning?: string | null;
  /** Your own note, saved onto the item as its first note. */
  comment: string;
  /** Claude's reasoning from a suggestion that landed (not an error), saved with the item. */
  claudeNote?: string | null;
  /** False until a suggestion lands (or fails), so a quick save doesn't race it. */
  settled: boolean;
  duplicate: boolean;
};

export type AddTrayHandle = {
  open: () => void;
  addUrl: (url: string) => void;
  addFiles: (files: File[]) => void;
};

const STAGE_LABEL: Record<Stage, string> = {
  reading: 'Reading the page',
  filing: 'Filing',
  ready: '',
  saving: 'Saving',
  saved: 'Saved',
  error: '',
};

let seq = 0;
const newId = () => `add-${Date.now().toString(36)}-${(seq++).toString(36)}`;

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export default function AddTray({
  ref,
  types,
  collections,
  existingUrls,
  onCollectionCreated,
  onSaved,
  context,
}: {
  ref: React.Ref<AddTrayHandle>;
  /** Where the tray was opened; 'resources' nudges Claude toward filing as a resource. */
  context?: 'resources';
  types: LibraryTypeDef[];
  collections: LibraryCollection[];
  existingUrls: Set<string>;
  onCollectionCreated: (c: LibraryCollection) => void;
  onSaved: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  /** Keep the tray open for the next one after saving (like Jira's “Create another”). */
  const [another, setAnother] = usePersistentFlag('library:add-another');
  const anotherRef = useRef(another);
  anotherRef.current = another;
  const [entries, setEntries] = useState<Entry[]>([]);
  const [input, setInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const entriesRef = useRef(entries);
  entriesRef.current = entries;

  const patch = useCallback((id: string, p: Partial<Entry> | ((e: Entry) => Partial<Entry>)) => {
    setEntries((list) => list.map((e) => (e.id === id ? { ...e, ...(typeof p === 'function' ? p(e) : p) } : e)));
  }, []);

  const suggest = useCallback(
    async (id: string, body: Record<string, unknown>) => {
      patch(id, { stage: 'filing' });
      try {
        const res = await fetch('/api/ingest/suggest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(context ? { ...body, addedFrom: context } : body),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.suggestion) {
          const s = json.suggestion;
          patch(id, (e) => ({
            stage: e.stage === 'filing' ? 'ready' : e.stage,
            settled: true,
            reason: s.reason || null,
            claudeNote: s.reason || null,
            title: s.title || e.title,
            filing: {
              section: s.section,
              typeId: s.typeId,
              resourceGroup: s.resourceGroup,
              collectionIds: s.collectionIds ?? [],
            },
          }));
          return;
        }
        const reason = json.error === 'not-configured' ? null : json.error || 'Couldn’t suggest a Type';
        patch(id, (e) => ({ stage: e.stage === 'filing' ? 'ready' : e.stage, settled: true, reason }));
      } catch {
        patch(id, (e) => ({ stage: e.stage === 'filing' ? 'ready' : e.stage, settled: true, reason: 'Couldn’t suggest a Type' }));
      }
    },
    [patch, context],
  );

  const addUrl = useCallback(
    (raw: string) => {
      const url = /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`;
      const id = newId();
      setOpen(true);
      setEntries((list) => [
        {
          id,
          stage: 'reading',
          error: null,
          note: null,
          url,
          file: null,
          preview: null,
          poster: null,
          kind: 'link',
          meta: null,
          title: hostOf(url),
          host: hostOf(url),
          filing: EMPTY_FILING,
          reason: null,
          comment: '',
          settled: false,
          duplicate: existingUrls.has(url),
        },
        ...list,
      ]);
      (async () => {
        const res = await fetch('/api/ingest/metadata', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url }),
        }).catch(() => null);
        const json = res ? await res.json().catch(() => ({})) : {};
        if (!res?.ok || !json.metadata) {
          // Still fileable by hand: keep the bare link, and still suggest a Type from the address.
          patch(id, { stage: 'filing', warning: json.error || 'Couldn’t read that page. It can still be filed, with a screenshot.' });
          const host = hostOf(url);
          await suggest(id, { title: host, url, host, siteName: null, author: null, description: null, mediaKind: 'link', imageUrl: null });
          return;
        }
        const m: Meta = json.metadata;
        const visuals: IngestVisual[] = m.media?.length ? m.media : [{ imageUrl: m.imageUrl, videoUrl: m.videoUrl }];
        const duplicate = existingUrls.has(m.url) || existingUrls.has(url);
        // A post with several visuals: one card (and one item) per visual, filed on its own.
        // They share the source, so the library stacks them back together.
        const ids = visuals.map((_, i) => (i === 0 ? id : newId()));
        const cardFor = (v: IngestVisual, i: number): Partial<Entry> => ({
          meta: { ...m, imageUrl: v.imageUrl, videoUrl: v.videoUrl, reducedTo: v.reducedTo ?? null },
          url: m.url,
          title: m.title,
          host: visuals.length > 1 ? `${m.host} · ${i + 1} of ${visuals.length}` : m.host,
          preview: v.imageUrl,
          kind: v.videoUrl ? 'video' : m.source === 'image' ? 'image' : 'link',
          duplicate,
        });
        setEntries((list) => {
          const at = list.findIndex((e) => e.id === id);
          if (at < 0) return list;
          const first = { ...list[at], ...cardFor(visuals[0], 0) };
          const rest: Entry[] = visuals.slice(1).map((v, i) => ({ ...first, ...cardFor(v, i + 1), id: ids[i + 1], stage: 'filing', comment: '' }));
          return [...list.slice(0, at), first, ...rest, ...list.slice(at + 1)];
        });
        const textOnly = isTextOnlyPost(m);
        await Promise.all(
          visuals.map(async (v, i) => {
            await suggest(ids[i], {
              title: m.title,
              url: m.url,
              host: m.host,
              siteName: m.siteName,
              author: m.author,
              description: m.description,
              mediaKind: v.videoUrl ? 'video post' : m.source === 'image' ? 'image' : textOnly ? 'text-only post' : 'link',
              imageUrl: v.imageUrl,
            });
            // Nothing to look at: it's read, not looked at, so it lives under References.
            if (textOnly)
              patch(ids[i], (e) => ({
                filing: { ...e.filing, section: 'resources', typeId: null, resourceGroup: TEXT_ONLY_GROUP },
                reason: 'A post with only text goes under Resources › References.',
              }));
          }),
        );
      })();
    },
    [existingUrls, patch, suggest],
  );

  const addFiles = useCallback(
    (files: File[]) => {
      const accepted = files.filter((f) => ACCEPTED_TYPES.includes(f.type));
      if (accepted.length < files.length) setInputError('Some files were skipped (images, video and PDF only).');
      if (!accepted.length) return;
      setOpen(true);
      const created: Entry[] = accepted.map((file) => {
        const kind = mediaKindOf(file);
        return {
          id: newId(),
          stage: 'filing',
          error: null,
          note: null,
          url: null,
          file,
          preview: kind === 'image' || kind === 'gif' ? URL.createObjectURL(file) : null,
          poster: null,
          kind,
          meta: null,
          title: file.name.replace(/\.[a-z0-9]{2,5}$/i, ''),
          host: `${file.type.split('/')[1]?.replace('quicktime', 'mov').replace('svg+xml', 'svg').toUpperCase()} · ${(file.size / 1024 / 1024).toFixed(1)} MB`,
          filing: EMPTY_FILING,
          reason: null,
          comment: '',
          settled: false,
          duplicate: false,
        };
      });
      setEntries((list) => [...created.reverse(), ...list]);
      for (const e of created) {
        (async () => {
          let imageData: string | null = null;
          if (e.kind === 'video') {
            const objectUrl = URL.createObjectURL(e.file!);
            const poster = await videoPoster(objectUrl);
            URL.revokeObjectURL(objectUrl);
            if (poster) {
              const posterUrl = URL.createObjectURL(poster);
              patch(e.id, { poster, preview: posterUrl });
              imageData = await previewDataUrl(posterUrl);
            }
          } else if (e.preview) {
            imageData = await previewDataUrl(e.preview);
          }
          await suggest(e.id, {
            title: e.title,
            fileName: e.file!.name,
            mediaKind: e.kind,
            imageData,
          });
        })();
      }
    },
    [patch, suggest],
  );

  const save = useCallback(
    async (id: string) => {
      const e = entriesRef.current.find((x) => x.id === id);
      if (!e || e.stage === 'saving' || e.stage === 'saved') return;
      patch(id, { stage: 'saving', error: null, note: null });
      try {
        const form = new FormData();
        const payload: Record<string, unknown> = {
          title: e.title.trim(),
          url: e.url,
          description: e.meta?.description ?? null,
          claudeNote: e.claudeNote ?? null,
          source: e.meta?.source ?? null,
          ...e.filing,
          remoteImageUrl: e.meta?.imageUrl ?? null,
          remoteVideoUrl: e.meta?.videoUrl ?? null,
          reducedTo: e.meta?.reducedTo ?? null,
          creator: e.meta?.creator ?? null,
          fileName: e.file?.name ?? null,
          screenshot: Boolean(e.url && e.file),
        };
        if (e.file) {
          if (e.file.size > DIRECT_UPLOAD_LIMIT) {
            const { upload } = await import('@vercel/blob/client');
            const blob = await upload(e.file.name, e.file, {
              access: 'private',
              handleUploadUrl: '/api/ingest/blob',
              multipart: e.file.size > 40 * 1024 * 1024,
              contentType: e.file.type,
              onUploadProgress: ({ percentage }) => patch(id, { note: `Uploading ${Math.round(percentage)}%` }),
            });
            payload.blobUrl = blob.url;
            patch(id, { note: null });
          } else {
            form.set('file', e.file);
          }
        }
        if (e.poster) form.set('poster', new File([e.poster], 'poster.jpg', { type: 'image/jpeg' }));
        form.set('payload', JSON.stringify(payload));
        const res = await fetch('/api/ingest/save', { method: 'POST', body: form });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || `Save failed (${res.status})`);
        const itemId: string | undefined = json.id;
        let noteFailed = false;
        const comment = e.comment.trim();
        if (comment && itemId) {
          const n = await fetch('/api/comments', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ elementId: itemId, text: comment }),
          }).catch(() => null);
          noteFailed = !n?.ok;
        }
        patch(id, { stage: 'saved' });
        onSaved();
        void describeNew();
        const title = e.title.trim() || 'Item';
        const action = itemId ? { label: 'Open', onClick: () => router.push(`/elements/${itemId}`) } : undefined;
        if (noteFailed) toast.error(`Added “${title}”, but its note didn’t save`, { action, duration: 6000 });
        else if (json.videoMissed) toast.error(`Added “${title}” as a link: its video couldn’t be copied`, { action, duration: 7000 });
        else toast.success(`Added “${title}”`, { action, duration: 5000 });
        if (anotherRef.current) requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
        window.setTimeout(() => {
          setEntries((list) => {
            const gone = list.find((x) => x.id === id);
            if (gone?.preview?.startsWith('blob:')) URL.revokeObjectURL(gone.preview);
            return list.filter((x) => x.id !== id);
          });
        }, 900);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Save failed';
        patch(id, {
          stage: 'error',
          note: null,
          error: /Blob|not set up/i.test(message) ? 'Files over 4 MB need a Vercel Blob store (see setup notes).' : message,
        });
      }
    },
    [onSaved, patch, router],
  );

  const remove = useCallback((id: string) => {
    setEntries((list) => {
      const gone = list.find((x) => x.id === id);
      if (gone?.preview?.startsWith('blob:')) URL.revokeObjectURL(gone.preview);
      return list.filter((x) => x.id !== id);
    });
  }, []);

  const saveAll = useCallback(async () => {
    for (const e of entriesRef.current.filter((x) => x.stage === 'ready' || x.stage === 'error')) {
      await save(e.id);
    }
  }, [save]);

  useImperativeHandle(
    ref,
    () => ({
      open: () => {
        setOpen(true);
        requestAnimationFrame(() => inputRef.current?.focus());
      },
      addUrl,
      addFiles,
    }),
    [addFiles, addUrl],
  );

  // Close the tray once it empties after saving.
  const hadEntries = useRef(false);
  useEffect(() => {
    if (entries.length) hadEntries.current = true;
    else if (hadEntries.current) {
      hadEntries.current = false;
      // With “Add another” on, stay open and ready for the next link.
      if (anotherRef.current) inputRef.current?.focus({ preventScroll: true });
      else setOpen(false);
    }
  }, [entries.length]);

  function submitInput() {
    const v = input.trim();
    if (!v) return;
    const urls = v.split(/\s+/).filter(looksLikeUrl);
    if (!urls.length) {
      setInputError('That doesn’t look like a link.');
      return;
    }
    urls.forEach(addUrl);
    setInput('');
    setInputError(null);
  }

  const working = entries.filter((e) => e.stage === 'reading' || e.stage === 'filing' || e.stage === 'saving').length;
  const ready = entries.filter((e) => e.stage === 'ready' || e.stage === 'error').length;

  return (
    <>
      <AnimatePresence>
        {!open && entries.length > 0 && (
          <motion.button
            key="pill"
            type="button"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            onClick={() => setOpen(true)}
            className="fixed bottom-16 right-4 z-[55] h-8 px-3 rounded-box bg-ink text-off-white shadow-[0_12px_32px_-12px_rgba(0,0,0,0.4)]"
          >
            Adding · {entries.length}
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <motion.section
            key="tray"
            aria-label="Add to library"
            initial={{ opacity: 0, y: 10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.99, transition: { duration: DURATION.fast } }}
            transition={{ duration: DURATION.panel, ease: EASE_OUT }}
            style={{ transformOrigin: 'bottom right' }}
            className="fixed bottom-16 right-4 z-[55] w-[min(420px,calc(100vw-2rem))] max-h-[min(720px,calc(100dvh-5rem))] flex flex-col rounded-[8px] border border-hairline bg-off-white/95 backdrop-blur-md shadow-[0_24px_64px_-24px_rgba(0,0,0,0.35)]"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                setOpen(false);
              }
            }}
          >
            <div className="flex items-center gap-2 px-3 h-11 border-b border-hairline shrink-0">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setInputError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    submitInput();
                  }
                }}
                onPaste={(e) => {
                  const files = Array.from(e.clipboardData.files);
                  if (files.length) {
                    e.preventDefault();
                    addFiles(files);
                  }
                }}
                placeholder="Paste a link, or drop files"
                spellCheck={false}
                autoComplete="off"
                className="flex-1 min-w-0 bg-transparent placeholder:text-muted focus:outline-none"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="h-7 px-2 rounded-box text-muted hover:text-ink transition-colors duration-150 ease-out"
              >
                Browse
              </button>
              <input
                ref={fileRef}
                type="file"
                multiple
                accept={ACCEPTED_TYPES.join(',')}
                className="hidden"
                onChange={(e) => {
                  addFiles(Array.from(e.target.files ?? []));
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-7 w-7 -mr-1 rounded-box text-muted hover:text-ink transition-colors duration-150 ease-out"
                aria-label={entries.length ? 'Minimise' : 'Close'}
                title="Esc"
              >
                ×
              </button>
            </div>

            <AnimatePresence initial={false}>
              {inputError && (
                <motion.p
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="px-3 pt-2 text-ink overflow-hidden"
                >
                  {inputError}
                </motion.p>
              )}
            </AnimatePresence>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 flex flex-col gap-2">
              {entries.length === 0 && (
                <p className="px-1 py-6 text-center text-muted">
                  Links are read and filed automatically.
                  <br />
                  Drop images, video or PDFs anywhere on the page.
                </p>
              )}
              <AnimatePresence initial={false} mode="popLayout">
                {entries.map((e, i) => (
                  <Card
                    key={e.id}
                    entry={e}
                    index={i}
                    types={types}
                    collections={collections}
                    onCollectionCreated={onCollectionCreated}
                    onChange={(p) => patch(e.id, p)}
                    onSave={() => save(e.id)}
                    onRemove={() => remove(e.id)}
                  />
                ))}
              </AnimatePresence>
            </div>

            <div className="flex items-center justify-between gap-2 px-3 h-11 border-t border-hairline shrink-0">
              <Switch checked={another} onChange={setAnother} label="Add another" title="Keep this open after saving, for the next one" />
              {entries.length > 1 && (
                <span className="flex items-center gap-2.5">
                  <span className="text-muted tabular-nums">
                    {working ? `${working} working · ` : ''}
                    {ready} ready
                  </span>
                  <button
                    type="button"
                    disabled={!ready}
                    onClick={saveAll}
                    className="h-7 px-2.5 rounded-box bg-ink text-off-white disabled:opacity-40 transition-opacity duration-150 ease-out"
                  >
                    Save all
                  </button>
                </span>
              )}
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}

function Card({
  entry: e,
  index,
  types,
  collections,
  onCollectionCreated,
  onChange,
  onSave,
  onRemove,
}: {
  entry: Entry;
  index: number;
  types: LibraryTypeDef[];
  collections: LibraryCollection[];
  onCollectionCreated: (c: LibraryCollection) => void;
  onChange: (p: Partial<Entry>) => void;
  onSave: () => void;
  onRemove: () => void;
}) {
  const working = e.stage === 'reading' || e.stage === 'filing' || e.stage === 'saving';
  const filed = e.filing.section === 'library' ? e.filing.typeId : e.filing.resourceGroup;
  const label = e.note ?? (e.stage === 'error' ? e.error : e.stage === 'ready' && !filed ? 'Choose a Type' : STAGE_LABEL[e.stage]);
  // Any link can take a screenshot of yours, dropped on or picked: in place of the page's own picture, or where there was none.
  const hasPicture = Boolean(e.file || e.meta?.imageUrl);
  const canAddShot = e.kind === 'link' && Boolean(e.url) && e.stage !== 'reading' && e.stage !== 'saving' && e.stage !== 'saved';
  const shotRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const takeShot = (file: File | undefined) => {
    if (!file || !/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type)) return;
    if (e.preview?.startsWith('blob:')) URL.revokeObjectURL(e.preview);
    onChange({ file, preview: URL.createObjectURL(file) });
  };

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 8, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.99, filter: 'blur(2px)' }}
      transition={{
        duration: 0.24,
        ease: EASE_OUT,
        delay: e.stage === 'reading' || e.stage === 'filing' ? Math.min(index, 4) * 0.03 : 0,
        layout: { type: 'spring', duration: 0.32, bounce: 0.06 },
      }}
      className="relative rounded-[6px] border border-hairline bg-surface/70 p-2.5"
      onKeyDown={(ev) => {
        if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') {
          ev.preventDefault();
          onSave();
        }
      }}
    >
      {working && <span aria-hidden className="ingest-border pointer-events-none absolute -inset-px rounded-[6px]" />}

      <div className="flex gap-3">
        <div
          className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-box bg-well ${dragging ? 'ring-1 ring-ink/50' : ''}`}
          onDragOver={
            canAddShot
              ? (ev) => {
                  if (!ev.dataTransfer.types.includes('Files')) return;
                  ev.preventDefault();
                  ev.stopPropagation();
                  setDragging(true);
                }
              : undefined
          }
          onDragLeave={canAddShot ? () => setDragging(false) : undefined}
          onDrop={
            canAddShot
              ? (ev) => {
                  ev.preventDefault();
                  ev.stopPropagation();
                  setDragging(false);
                  takeShot(ev.dataTransfer.files[0]);
                }
              : undefined
          }
        >
          {canAddShot && (
            <>
              <input
                ref={shotRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                className="hidden"
                onChange={(ev) => {
                  takeShot(ev.target.files?.[0]);
                  ev.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => shotRef.current?.click()}
                title={hasPicture ? 'Use a different screenshot (or drop one here)' : 'Add a screenshot (or drop one here)'}
                aria-label={hasPicture ? 'Use a different screenshot' : 'Add a screenshot'}
                className={`group/shot absolute inset-0 z-10 flex items-center justify-center rounded-box text-[11px] text-muted transition-colors duration-150 ease-out hover:text-ink ${
                  hasPicture ? 'hover:bg-shade/40' : 'border border-dashed border-black/[0.16] hover:border-black/[0.3]'
                }`}
              >
                <span className={hasPicture ? 'text-white opacity-0 transition-opacity duration-150 ease-out group-hover/shot:opacity-100 group-focus-visible/shot:opacity-100' : ''}>
                  {hasPicture ? 'Replace' : '+ Image'}
                </span>
              </button>
            </>
          )}
          <AnimatePresence>
            {e.preview ? (
              <motion.img
                key={e.preview}
                src={e.preview}
                alt=""
                initial={{ opacity: 0, scale: 1.04, filter: 'blur(6px)' }}
                animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                transition={{ duration: 0.36, ease: EASE_OUT }}
                className="absolute inset-0 h-full w-full object-cover"
                referrerPolicy="no-referrer"
                onError={(ev) => ((ev.target as HTMLImageElement).style.display = 'none')}
              />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center text-muted uppercase text-[11px] tracking-wide">
                {e.stage === 'reading' ? <span className="ingest-shimmer absolute inset-0" /> : canAddShot ? null : e.kind}
              </span>
            )}
          </AnimatePresence>
          <AnimatePresence>
            {e.stage === 'saved' && (
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="absolute inset-0 flex items-center justify-center bg-ink/60 text-off-white"
              >
                <motion.svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                  <motion.path
                    d="M4 9.5l3.2 3L14 5.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.28, ease: EASE_OUT }}
                  />
                </motion.svg>
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        <div className="min-w-0 flex-1 flex flex-col">
          <input
            value={e.title}
            onChange={(ev) => onChange({ title: ev.target.value })}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter' && !(ev.metaKey || ev.ctrlKey)) (ev.target as HTMLInputElement).blur();
            }}
            spellCheck={false}
            aria-label="Title"
            className="w-full bg-transparent font-content text-ink focus:outline-none truncate rounded-[2px] focus:bg-off-white-dark/60 -mx-1 px-1"
          />
          <p className="text-muted truncate" title={e.warning ?? undefined}>
            {e.host}
            {e.warning && !e.file && <span> · couldn’t read the page</span>}
            {e.meta?.creator && <span> · {e.meta.creator.handle ?? e.meta.creator.name}</span>}
            {e.duplicate && <span className="text-muted"> · already saved</span>}
          </p>
          <div className="mt-auto h-5 relative overflow-hidden">
            <AnimatePresence mode="popLayout" initial={false}>
              {label && (
                <motion.p
                  key={label}
                  initial={{ opacity: 0, y: 6, filter: 'blur(2px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -6, filter: 'blur(2px)' }}
                  transition={{ duration: DURATION.standard, ease: EASE_OUT }}
                  className={`truncate ${e.stage === 'error' ? 'text-ink' : 'text-muted'}`}
                >
                  {label}
                  {working && <Ellipsis />}
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {e.stage !== 'reading' && e.stage !== 'saved' && (
          <motion.div
            key="filing"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: DURATION.standard, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            <div className="pt-2.5">
              <motion.div
                animate={{ opacity: e.settled ? 1 : 0.45, filter: e.settled ? 'blur(0px)' : 'blur(1.5px)' }}
                transition={{ duration: 0.3, ease: EASE_OUT }}
              >
                <FilingEditor
                  idPrefix={e.id}
                  value={e.filing}
                  onChange={(filing) => onChange({ filing })}
                  types={types}
                  collections={collections}
                  onCollectionCreated={onCollectionCreated}
                  disabled={e.stage === 'saving'}
                />
              </motion.div>
              {e.warning && !e.file && <p className="mt-2 text-muted leading-snug">{e.warning}</p>}
              <AnimatePresence initial={false}>
                {e.reason && (
                  <motion.p
                    key={e.reason}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: DURATION.standard, ease: EASE_OUT, delay: 0.12 }}
                    className="mt-2 font-content italic text-muted leading-snug"
                  >
                    {e.reason}
                  </motion.p>
                )}
              </AnimatePresence>
              <NoteField value={e.comment} onChange={(comment) => onChange({ comment })} disabled={e.stage === 'saving'} />
              <div className="mt-2.5 flex items-center justify-end gap-1">
                <button
                  type="button"
                  onClick={onRemove}
                  disabled={e.stage === 'saving'}
                  className="h-7 px-2 rounded-box text-muted hover:text-ink transition-colors duration-150 ease-out disabled:opacity-40"
                >
                  Remove
                </button>
                <button
                  type="button"
                  onClick={onSave}
                  disabled={e.stage === 'saving' || e.stage === 'filing' || !filed}
                  title={!filed ? 'Choose a Type first' : '⌘↵'}
                  className="h-7 px-2.5 rounded-box bg-ink text-off-white disabled:opacity-40 transition-opacity duration-150 ease-out"
                >
                  {e.stage === 'error' ? 'Retry' : 'Save'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}

/** An optional note saved onto the item as it's added. Grows with what you write; ⌘↵ saves the card. */
export function NoteField({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(ev) => onChange(ev.target.value)}
      disabled={disabled}
      rows={1}
      maxLength={4000}
      placeholder="Add a note"
      aria-label="Note"
      className="mt-2.5 block w-full resize-none rounded-box border border-hairline bg-off-white/60 px-2 py-1.5 leading-snug placeholder:text-muted transition-colors duration-150 ease-out focus:border-black/[0.18] focus:bg-off-white focus:outline-none disabled:opacity-50"
    />
  );
}

export function Ellipsis() {
  return (
    <span aria-hidden className="ingest-ellipsis">
      <span>.</span>
      <span>.</span>
      <span>.</span>
    </span>
  );
}
