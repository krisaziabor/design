'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import type {
  MobbinData,
  MobbinFolder,
  MobbinPlatform,
  MobbinQuery,
  MobbinResult,
} from '@/app/lib/mobbin-types';
import { DURATION, EASE_OUT, ENTER } from '@/app/lib/motion';

const POLL_MS = 8000;

async function api(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Something went wrong');
  return json;
}

function ago(iso: string | null) {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const STATUS_LABEL: Record<MobbinQuery['status'], string> = {
  queued: 'Queued',
  running: 'Searching',
  done: '',
  failed: 'Failed',
};

/**
 * Mobbin searches. A search is queued here; the scheduled Claude task on the personal
 * Mac runs it through the Mobbin connector and saves the screens back. Results stay
 * with their search; saving one copies it into the library.
 */
export default function MobbinHome({ data }: { data: MobbinData }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [queries, setQueries] = useState(data.queries);
  const [folders, setFolders] = useState(data.folders);
  useEffect(() => setQueries(data.queries), [data.queries]);
  useEffect(() => setFolders(data.folders), [data.folders]);

  const selectedId = params.get('q') ?? queries[0]?.id ?? null;
  const selected = queries.find((q) => q.id === selectedId) ?? null;
  const select = (id: string | null) =>
    router.replace(id ? `${pathname}?q=${encodeURIComponent(id)}` : pathname, { scroll: false });

  // Poll while the Mac has work outstanding.
  const busy = queries.some((q) => q.status === 'queued' || q.status === 'running');
  useEffect(() => {
    if (!busy) return;
    const t = window.setInterval(() => router.refresh(), POLL_MS);
    return () => window.clearInterval(t);
  }, [busy, router]);

  const patchLocal = (id: string, change: Partial<MobbinQuery>) =>
    setQueries((qs) => qs.map((q) => (q.id === id ? { ...q, ...change } : q)));

  async function act(
    id: string,
    body: Record<string, unknown>,
    optimistic: Partial<MobbinQuery>,
    done?: string
  ) {
    const before = queries.find((q) => q.id === id);
    patchLocal(id, optimistic);
    try {
      await api(`/api/mobbin/queries/${id}`, 'PATCH', body);
      if (done) toast(done);
      router.refresh();
    } catch (e) {
      if (before) patchLocal(id, before);
      toast.error(e instanceof Error ? e.message : 'Could not save');
    }
  }

  async function remove(q: MobbinQuery) {
    if (
      !window.confirm(
        `Delete “${q.query}” and its ${q.results.length} results? Screens already saved to the library stay.`
      )
    )
      return;
    setQueries((qs) => qs.filter((x) => x.id !== q.id));
    if (selectedId === q.id) select(null);
    try {
      await api(`/api/mobbin/queries/${q.id}`, 'DELETE');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete');
      router.refresh();
    }
  }

  async function search(query: string, platform: MobbinPlatform) {
    const json = await api('/api/mobbin/queries', 'POST', { query, platform });
    toast(
      json.existing
        ? 'Already searched — moved to the top'
        : 'Queued. Your Mac will run it shortly.'
    );
    select(json.id);
    router.refresh();
  }

  async function newFolder() {
    const name = window.prompt('Folder name')?.trim();
    if (!name) return null;
    try {
      const json = await api('/api/mobbin/folders', 'POST', { name });
      setFolders((fs) => [...fs, json.folder].sort((a, b) => a.name.localeCompare(b.name)));
      router.refresh();
      return json.folder as MobbinFolder;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not create folder');
      return null;
    }
  }

  async function renameFolder(f: MobbinFolder) {
    const name = window.prompt('Rename folder', f.name)?.trim();
    if (!name || name === f.name) return;
    setFolders((fs) => fs.map((x) => (x.id === f.id ? { ...x, name } : x)));
    try {
      await api('/api/mobbin/folders', 'PATCH', { id: f.id, name });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not rename');
      router.refresh();
    }
  }

  async function deleteFolder(f: MobbinFolder) {
    if (!window.confirm(`Delete the folder “${f.name}”? Its searches move back to Recent.`)) return;
    setFolders((fs) => fs.filter((x) => x.id !== f.id));
    setQueries((qs) => qs.map((q) => (q.folderId === f.id ? { ...q, folderId: null } : q)));
    try {
      await api('/api/mobbin/folders', 'DELETE', { id: f.id });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete folder');
      router.refresh();
    }
  }

  async function save(q: MobbinQuery, r: MobbinResult) {
    const mark = (savedElementId: string | null) =>
      setQueries((qs) =>
        qs.map((x) =>
          x.id === q.id
            ? {
                ...x,
                results: x.results.map((y) => (y.key === r.key ? { ...y, savedElementId } : y)),
              }
            : x
        )
      );
    mark('pending');
    try {
      const json = await api('/api/mobbin/save', 'POST', { queryId: q.id, key: r.key });
      mark(json.id);
      toast(json.existing ? 'Already in the library' : `Saved ${r.appName} to the library`);
    } catch (e) {
      mark(null);
      toast.error(e instanceof Error ? e.message : 'Could not save');
    }
  }

  const pinned = queries.filter((q) => q.pinned);
  const recent = queries.filter((q) => !q.pinned && !q.folderId);

  return (
    <main className="min-h-dvh bg-off-white text-ink text-[14px] leading-[1.5]">
      <div className="mx-auto max-w-[1400px] px-4 md:px-6">
        <nav className="flex h-14 items-center justify-between text-muted">
          <Link href="/" className="hover:text-ink transition-colors duration-150 ease-out">
            ← Library
          </Link>
          <a
            href="https://mobbin.com"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-ink transition-colors duration-150 ease-out"
          >
            mobbin.com ↗
          </a>
        </nav>

        <div className="grid gap-8 pb-24 md:grid-cols-[260px_minmax(0,1fr)] md:gap-10">
          <aside className="md:sticky md:top-4 md:self-start md:max-h-[calc(100dvh-2rem)] md:overflow-y-auto">
            <h1 className="mt-6 font-content">Mobbin</h1>
            <p className="mt-1 text-muted">
              Searches run on your Mac. Save the screens worth keeping.
            </p>

            <SearchForm onSearch={search} />

            <div className="mt-8 flex flex-col gap-6">
              {pinned.length > 0 && (
                <QueryGroup title="Pinned">
                  {pinned.map((q) => (
                    <QueryRow
                      key={q.id}
                      q={q}
                      active={q.id === selectedId}
                      onSelect={() => select(q.id)}
                    />
                  ))}
                </QueryGroup>
              )}
              {folders.map((f) => {
                const inFolder = queries.filter((q) => !q.pinned && q.folderId === f.id);
                return (
                  <QueryGroup
                    key={f.id}
                    title={f.name}
                    actions={
                      <span className="flex gap-2 opacity-0 group-hover/section:opacity-100 focus-within:opacity-100 transition-opacity duration-150 ease-out">
                        <button
                          type="button"
                          onClick={() => renameFolder(f)}
                          className="hover:text-ink"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteFolder(f)}
                          className="hover:text-ink"
                        >
                          Delete
                        </button>
                      </span>
                    }
                  >
                    {inFolder.length === 0 && <li className="px-2 py-1 text-black/30">Empty</li>}
                    {inFolder.map((q) => (
                      <QueryRow
                        key={q.id}
                        q={q}
                        active={q.id === selectedId}
                        onSelect={() => select(q.id)}
                      />
                    ))}
                  </QueryGroup>
                );
              })}
              <QueryGroup
                title="Recent"
                actions={
                  <button
                    type="button"
                    onClick={newFolder}
                    className="hover:text-ink transition-colors duration-150 ease-out"
                  >
                    + Folder
                  </button>
                }
              >
                {recent.length === 0 && (
                  <li className="px-2 py-1 text-black/30">
                    {queries.length ? 'All filed' : 'Nothing yet'}
                  </li>
                )}
                {recent.map((q) => (
                  <QueryRow
                    key={q.id}
                    q={q}
                    active={q.id === selectedId}
                    onSelect={() => select(q.id)}
                  />
                ))}
              </QueryGroup>
            </div>
          </aside>

          <section className="min-w-0 md:pt-6">
            <AnimatePresence mode="wait" initial={false}>
              {selected ? (
                <motion.div
                  key={selected.id}
                  {...ENTER}
                  transition={{ duration: DURATION.standard, ease: EASE_OUT }}
                >
                  <QueryHeader
                    q={selected}
                    folders={folders}
                    onPin={() =>
                      act(selected.id, { pinned: !selected.pinned }, { pinned: !selected.pinned })
                    }
                    onFolder={async (folderId) => {
                      if (folderId === '__new') {
                        const f = await newFolder();
                        if (f) act(selected.id, { folderId: f.id }, { folderId: f.id });
                        return;
                      }
                      act(selected.id, { folderId }, { folderId });
                    }}
                    onMore={() =>
                      act(
                        selected.id,
                        { action: 'more' },
                        { status: 'queued' },
                        'Queued for more results'
                      )
                    }
                    onRetry={() =>
                      act(
                        selected.id,
                        { action: 'retry' },
                        { status: 'queued', error: null },
                        'Queued again'
                      )
                    }
                    onDelete={() => remove(selected)}
                  />
                  <Results q={selected} onSave={(r) => save(selected, r)} />
                </motion.div>
              ) : (
                <motion.p key="empty" {...ENTER} className="mt-16 text-muted font-content italic">
                  Search for a flow, a screen or a pattern — “onboarding”, “paywall”, “empty
                  states”.
                </motion.p>
              )}
            </AnimatePresence>
          </section>
        </div>
      </div>
    </main>
  );
}

function SearchForm({ onSearch }: { onSearch: (q: string, p: MobbinPlatform) => Promise<void> }) {
  const [value, setValue] = useState('');
  const [platform, setPlatform] = useState<MobbinPlatform>('ios');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !t.closest('input, textarea, [contenteditable]')) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <form
      className="mt-5 flex flex-col gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const q = value.trim();
        if (q.length < 2 || busy) return;
        setBusy(true);
        try {
          await onSearch(q, platform);
          setValue('');
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Could not queue');
        } finally {
          setBusy(false);
        }
      }}
    >
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Search Mobbin…"
        aria-label="Search Mobbin"
        spellCheck={false}
        maxLength={120}
        className="h-9 w-full rounded-[6px] border border-hairline bg-white px-2.5 placeholder:text-muted focus:outline-none focus:border-black/25 transition-colors duration-150 ease-out"
      />
      <div className="flex items-center gap-2">
        <div
          role="radiogroup"
          aria-label="Platform"
          className="relative grid flex-1 grid-cols-2 rounded-[5px] bg-off-white-dark p-0.5"
        >
          {(['ios', 'web'] as const).map((p) => {
            const on = platform === p;
            return (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setPlatform(p)}
                className={`relative h-7 rounded-box transition-colors duration-150 ease-out ${on ? 'text-ink' : 'text-muted hover:text-ink'}`}
              >
                {on && (
                  <motion.span
                    layoutId="mobbin-platform"
                    className="absolute inset-0 rounded-box bg-white shadow-[0_1px_2px_rgba(0,0,0,0.08),0_0_0_1px_rgba(0,0,0,0.04)]"
                    transition={{ type: 'spring', duration: 0.3, bounce: 0.1 }}
                  />
                )}
                <span className="relative">{p === 'ios' ? 'iOS' : 'Web'}</span>
              </button>
            );
          })}
        </div>
        <button
          type="submit"
          disabled={busy || value.trim().length < 2}
          className="h-8 rounded-box bg-ink px-3 text-off-white transition-opacity duration-150 ease-out disabled:opacity-30 active:scale-[0.98]"
        >
          {busy ? 'Queuing…' : 'Search'}
        </button>
      </div>
    </form>
  );
}

function QueryGroup({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="group/section">
      <div className="mb-1 flex items-baseline justify-between gap-2 px-2 text-muted">
        <h2 className="font-content italic truncate">{title}</h2>
        {actions}
      </div>
      <ul className="flex flex-col">{children}</ul>
    </section>
  );
}

function QueryRow({
  q,
  active,
  onSelect,
}: {
  q: MobbinQuery;
  active: boolean;
  onSelect: () => void;
}) {
  const pending = q.status === 'queued' || q.status === 'running';
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={active ? 'true' : undefined}
        className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2 rounded-box px-2 py-1 text-left transition-colors duration-150 ease-out ${
          active ? 'bg-off-white-dark text-ink' : 'text-ink/80 hover:text-ink hover:bg-black/[0.02]'
        }`}
      >
        <span className="truncate">
          {q.query}
          <span className="ml-1.5 text-muted">{q.platform === 'ios' ? 'iOS' : 'Web'}</span>
        </span>
        <span className={`tabular-nums ${q.status === 'failed' ? 'text-accent' : 'text-muted'}`}>
          {pending ? (
            <span className="ingest-ellipsis">{STATUS_LABEL[q.status]}</span>
          ) : q.status === 'failed' ? (
            'Failed'
          ) : (
            q.results.length
          )}
        </span>
      </button>
    </li>
  );
}

function QueryHeader({
  q,
  folders,
  onPin,
  onFolder,
  onMore,
  onRetry,
  onDelete,
}: {
  q: MobbinQuery;
  folders: MobbinFolder[];
  onPin: () => void;
  onFolder: (id: string | null) => void;
  onMore: () => void;
  onRetry: () => void;
  onDelete: () => void;
}) {
  const pending = q.status === 'queued' || q.status === 'running';
  const saved = q.results.filter((r) => r.savedElementId && r.savedElementId !== 'pending').length;
  const btn =
    'h-7 rounded-box px-2 text-muted hover:text-ink hover:bg-black/[0.03] transition-colors duration-150 ease-out disabled:opacity-40';
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-hairline pb-3">
      <div className="min-w-0">
        <h2 className="truncate font-content text-[22px] leading-[1.2]">{q.query}</h2>
        <p className="mt-1 text-muted">
          {q.platform === 'ios' ? 'iOS' : 'Web'} · {q.results.length} screens
          {saved > 0 && ` · ${saved} saved`}
          {pending ? (
            <>
              {' · '}
              <span className="ingest-ellipsis">
                {q.status === 'running' ? 'Searching on your Mac' : 'Waiting for your Mac'}
              </span>
            </>
          ) : (
            q.completedAt && ` · ${ago(q.completedAt)}`
          )}
          {q.status === 'failed' && q.error && <span className="text-accent"> · {q.error}</span>}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" onClick={onPin} className={btn} aria-pressed={q.pinned}>
          {q.pinned ? 'Unpin' : 'Pin'}
        </button>
        <label className="relative">
          <span className="sr-only">Folder</span>
          <select
            value={q.folderId ?? ''}
            onChange={(e) => onFolder(e.target.value || null)}
            className={`${btn} appearance-none bg-transparent pr-5 cursor-pointer`}
          >
            <option value="">No folder</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
            <option value="__new">New folder…</option>
          </select>
          <span
            className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-muted"
            aria-hidden
          >
            ▾
          </span>
        </label>
        {q.status === 'failed' ? (
          <button type="button" onClick={onRetry} className={btn}>
            Retry
          </button>
        ) : (
          <button type="button" onClick={onMore} disabled={pending} className={btn}>
            More results
          </button>
        )}
        <button type="button" onClick={onDelete} className={btn}>
          Delete
        </button>
      </div>
    </header>
  );
}

function Results({ q, onSave }: { q: MobbinQuery; onSave: (r: MobbinResult) => void }) {
  const [open, setOpen] = useState<MobbinResult | null>(null);
  // Row order, so results read left to right in Mobbin's ranking. Screens on one platform share a shape.
  const cols =
    q.platform === 'ios'
      ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 items-start'
      : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 items-start';
  const pending = q.status === 'queued' || q.status === 'running';

  const order = useMemo(() => q.results, [q.results]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
      const i = order.findIndex((r) => r.key === open.key);
      if (e.key === 'ArrowRight' && i < order.length - 1) setOpen(order[i + 1]);
      if (e.key === 'ArrowLeft' && i > 0) setOpen(order[i - 1]);
      if (e.key === 's') onSave(open);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, order, onSave]);

  if (q.results.length === 0) {
    return (
      <div className={`${cols} mt-5 gap-x-3 gap-y-4`}>
        {pending ? (
          Array.from({ length: q.platform === 'ios' ? 10 : 6 }).map((_, i) => (
            <div
              key={i}
              className="ingest-shimmer rounded-[6px] bg-off-white-dark"
              style={{ aspectRatio: q.platform === 'ios' ? '9 / 19.5' : '16 / 10' }}
            />
          ))
        ) : (
          <p className="text-muted">No screens{q.status === 'failed' ? '' : ' found'}.</p>
        )}
      </div>
    );
  }

  const live = open ? (q.results.find((r) => r.key === open.key) ?? open) : null;

  return (
    <>
      <div className={`${cols} mt-5 gap-x-3 gap-y-4`}>
        {q.results.map((r, i) => (
          <motion.figure
            key={r.key}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: DURATION.standard,
              ease: EASE_OUT,
              delay: Math.min(i, 12) * 0.02,
            }}
            className="group relative min-w-0"
          >
            <button
              type="button"
              onClick={() => setOpen(r)}
              className="block w-full overflow-hidden rounded-[6px] bg-off-white-dark shadow-[0_0_0_1px_rgba(0,0,0,0.05)]"
              style={{ aspectRatio: r.aspect ?? undefined }}
              aria-label={`View ${r.appName} screen`}
            >
              {r.thumb && (
                <img
                  src={r.thumb}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              )}
            </button>
            <figcaption className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="truncate text-ink/80">{r.appName}</span>
              <SaveButton r={r} onSave={() => onSave(r)} />
            </figcaption>
          </motion.figure>
        ))}
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {live && (
              <motion.div
                key="lightbox"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: DURATION.fast, ease: EASE_OUT }}
                className="fixed inset-0 z-50 flex flex-col bg-off-white/95 backdrop-blur-sm"
                onClick={() => setOpen(null)}
              >
                <div
                  className="flex h-14 shrink-0 items-center justify-between gap-4 px-4 md:px-6"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="truncate">
                    {live.appName}
                    <span className="ml-2 text-muted tabular-nums">
                      {q.results.findIndex((r) => r.key === live.key) + 1} / {q.results.length}
                    </span>
                  </span>
                  <span className="flex items-center gap-1">
                    <a
                      href={live.mobbinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-7 rounded-box px-2 leading-7 text-muted hover:text-ink transition-colors duration-150 ease-out"
                    >
                      Open on Mobbin ↗
                    </a>
                    <SaveButton r={live} onSave={() => onSave(live)} solid />
                    <button
                      type="button"
                      onClick={() => setOpen(null)}
                      className="h-7 rounded-box px-2 text-muted hover:text-ink"
                      aria-label="Close"
                    >
                      Esc
                    </button>
                  </span>
                </div>
                <div className="flex min-h-0 flex-1 items-center justify-center p-4 pt-0 md:p-8 md:pt-0">
                  {live.full && (
                    <motion.img
                      key={live.key}
                      src={live.full}
                      alt={`${live.appName} screen`}
                      initial={{ opacity: 0, scale: 0.985 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: DURATION.standard, ease: EASE_OUT }}
                      onClick={(e) => e.stopPropagation()}
                      className="max-h-[calc(100dvh-5.5rem)] max-w-full rounded-[8px] object-contain shadow-[0_8px_40px_rgba(0,0,0,0.12),0_0_0_1px_rgba(0,0,0,0.05)]"
                    />
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}

function SaveButton({
  r,
  onSave,
  solid,
}: {
  r: MobbinResult;
  onSave: () => void;
  solid?: boolean;
}) {
  const pending = r.savedElementId === 'pending';
  const saved = Boolean(r.savedElementId) && !pending;
  if (saved) {
    return (
      <Link
        href={`/elements/${r.savedElementId}`}
        className="shrink-0 h-7 rounded-box px-2 leading-7 text-muted hover:text-ink transition-colors duration-150 ease-out"
        onClick={(e) => e.stopPropagation()}
      >
        In library ✓
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onSave();
      }}
      disabled={pending}
      className={`shrink-0 h-7 rounded-box px-2 transition-[color,background-color,opacity] duration-150 ease-out active:scale-[0.98] disabled:opacity-50 ${
        solid
          ? 'bg-ink text-off-white'
          : 'text-muted hover:text-ink sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100'
      }`}
    >
      {pending ? 'Saving…' : solid ? 'Save to library' : 'Save'}
    </button>
  );
}
