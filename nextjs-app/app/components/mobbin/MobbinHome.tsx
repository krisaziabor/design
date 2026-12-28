'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from '@/app/components/shell/toast';
import AppShell, { useShell } from '@/app/components/shell/AppShell';
import { SidebarButton, SidebarItem, SidebarSection } from '@/app/components/shell/AppSidebar';
import Menu, { type MenuItem } from '@/app/components/shell/Menu';
import { useDialogs } from '@/app/components/shell/Dialog';
import {
  GO_FURTHER,
  LOOK_IN_LIBRARY,
  isPending,
  type FeedbackRating,
  type MobbinBrief,
  type MobbinData,
  type MobbinFolder,
  type MobbinPlatformHint,
  type MobbinResult,
  type ResearchSource,
} from '@/app/lib/mobbin-types';
import ShareDialog from '@/app/components/element/ShareDialog';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { Composer, Thread, UserMessage, useAutoScroll } from './MobbinThread';
import { refreshResearch, RESEARCH_RAN_EVENT } from '@/app/components/research/store';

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

const quiet =
  'h-7 rounded-box px-2 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.03] hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent';


/**
 * Research briefs, laid out like a chat: briefs on the left, the selected brief as a
 * thread on the right. Claude plans searches from what you write and picks the source
 * for each. Are.na and museum searches run here, on the server; Mobbin searches run in the hourly
 * scheduled task. Both report each step, so the thread fills in live.
 */
export default function MobbinHome({ data }: { data: MobbinData }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [briefs, setBriefs] = useState(data.briefs);
  const [folders, setFolders] = useState(data.folders);
  useEffect(() => setBriefs(data.briefs), [data.briefs]);
  useEffect(() => setFolders(data.folders), [data.folders]);

  const selectedId = params.get('b');
  const selected = briefs.find((b) => b.id === selectedId) ?? null;
  const select = (id: string | null) => router.push(id ? `${pathname}?b=${encodeURIComponent(id)}` : pathname, { scroll: false });

  const [planningNew, setPlanningNew] = useState<string | null>(null);
  const [planningFollowUp, setPlanningFollowUp] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [sharing, setSharing] = useState(false);
  const { confirm, prompt, dialog } = useDialogs();

  // Waiting library, Are.na and museum searches are run by the ResearchDock (on every page, so a brief keeps
  // going wherever you are); refresh when one of its runs finishes, and tell it about changes.
  useEffect(() => {
    const onRan = () => router.refresh();
    window.addEventListener(RESEARCH_RAN_EVENT, onRan);
    return () => window.removeEventListener(RESEARCH_RAN_EVENT, onRan);
  }, [router]);
  const briefIds = briefs.map((b) => b.id).join();
  useEffect(() => {
    refreshResearch();
  }, [briefIds]);

  // Poll quickly while searches are running, slowly while it's only queued.
  const running = briefs.some((b) => b.searches.some((s) => s.status === 'running'));
  const queued = briefs.some((b) => b.searches.some((s) => s.status === 'queued'));
  useEffect(() => {
    if (!running && !queued) return;
    const t = window.setInterval(() => router.refresh(), running ? 3000 : 15000);
    return () => window.clearInterval(t);
  }, [running, queued, router]);

  // `/` focuses the composer, `n` starts a new brief.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (e.key === '/') {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (e.key === 'n') {
        e.preventDefault();
        select(null);
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patchLocal = (id: string, change: (b: MobbinBrief) => MobbinBrief) => setBriefs((bs) => bs.map((b) => (b.id === id ? change(b) : b)));

  async function act(id: string, body: Record<string, unknown>, optimistic?: (b: MobbinBrief) => MobbinBrief, done?: string) {
    const before = briefs.find((b) => b.id === id);
    if (optimistic) patchLocal(id, optimistic);
    try {
      await api(`/api/mobbin/briefs/${id}`, 'PATCH', body);
      if (done) toast(done);
      router.refresh();
    } catch (e) {
      if (before) patchLocal(id, () => before);
      toast.error(e instanceof Error ? e.message : 'Could not save');
    }
  }

  async function submitNew(text: string, platform: MobbinPlatformHint, sources: ResearchSource[], further: boolean) {
    setPlanningNew(text);
    try {
      const json = await api('/api/mobbin/briefs', 'POST', { brief: text, platform, sources, further });
      select(json.id);
      router.refresh();
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not plan searches');
      return false;
    } finally {
      setPlanningNew(null);
    }
  }

  async function submitFollowUp(text: string, how: { further?: boolean; library?: boolean } = {}) {
    if (!selected) return false;
    setPlanningFollowUp(text || (how.library ? LOOK_IN_LIBRARY : GO_FURTHER));
    try {
      await api(`/api/mobbin/briefs/${selected.id}`, 'POST', { text, ...how });
      router.refresh();
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not plan searches');
      return false;
    } finally {
      // Keep the optimistic turn until the refreshed brief arrives.
      window.setTimeout(() => setPlanningFollowUp(null), 600);
    }
  }

  async function remove(b: MobbinBrief) {
    const ok = await confirm({
      title: `Delete “${b.title}”?`,
      body: `Its ${b.results.length} results go with it. Anything already saved to the library stays.`,
      confirmLabel: 'Delete brief',
      destructive: true,
    });
    if (!ok) return;
    setBriefs((bs) => bs.filter((x) => x.id !== b.id));
    if (selectedId === b.id) select(null);
    try {
      await api(`/api/mobbin/briefs/${b.id}`, 'DELETE');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete');
    }
    router.refresh();
  }

  async function newFolder() {
    const name = await prompt({ title: 'New folder', placeholder: 'Folder name', confirmLabel: 'Create' });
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
    const name = await prompt({ title: 'Rename folder', value: f.name, confirmLabel: 'Rename' });
    if (!name || name === f.name) return;
    setFolders((fs) => fs.map((x) => (x.id === f.id ? { ...x, name } : x)));
    try {
      await api('/api/mobbin/folders', 'PATCH', { id: f.id, name });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not rename');
    }
    router.refresh();
  }

  async function deleteFolder(f: MobbinFolder) {
    const ok = await confirm({
      title: `Delete the folder “${f.name}”?`,
      body: 'Its briefs move back to Recent.',
      confirmLabel: 'Delete folder',
      destructive: true,
    });
    if (!ok) return;
    setFolders((fs) => fs.filter((x) => x.id !== f.id));
    setBriefs((bs) => bs.map((b) => (b.folderId === f.id ? { ...b, folderId: null } : b)));
    try {
      await api('/api/mobbin/folders', 'DELETE', { id: f.id });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete folder');
    }
    router.refresh();
  }

  async function save(b: MobbinBrief, r: MobbinResult) {
    if (r.savedElementId) return;
    const mark = (savedElementId: string | null) =>
      patchLocal(b.id, (x) => ({ ...x, results: x.results.map((y) => (y.key === r.key ? { ...y, savedElementId } : y)) }));
    mark('pending');
    try {
      const json = await api('/api/mobbin/save', 'POST', { briefId: b.id, key: r.key });
      mark(json.id);
      toast(json.existing ? 'Already in the library' : `Saved ${r.appName} to the library`);
    } catch (e) {
      mark(null);
      toast.error(e instanceof Error ? e.message : 'Could not save');
    }
  }

  async function rate(b: MobbinBrief, turnKey: string | null, rating: FeedbackRating, text?: string) {
    const local = { key: `local-${Date.now()}`, turnKey, rating, text: text ?? null, at: new Date().toISOString() };
    patchLocal(b.id, (x) => ({ ...x, feedback: [...x.feedback, local] }));
    try {
      await api(`/api/mobbin/briefs/${b.id}`, 'PATCH', { feedback: { turnKey, rating, text } });
      router.refresh();
      if (text === undefined) {
        toast('Thanks. Claude reads this when planning future briefs.', {
          action: {
            label: 'Add a note',
            onClick: async () => {
              const note = await prompt({
                title: 'What worked, or didn’t?',
                placeholder: 'e.g. too many dashboards, more editorial layouts',
                confirmLabel: 'Save note',
              });
              if (note?.trim()) rate(b, turnKey, rating, note.trim());
            },
          },
        });
      }
    } catch (e) {
      patchLocal(b.id, (x) => ({ ...x, feedback: x.feedback.filter((f) => f.key !== local.key) }));
      toast.error(e instanceof Error ? e.message : 'Could not save feedback');
    }
  }

  const scrollRef = useAutoScroll(selected ? `${selected.id}:${selected.results.length}:${selected.events.length}:${planningFollowUp}` : planningNew);
  const newBrief = () => {
    select(null);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const selectedRunning = Boolean(selected?.searches.some(isPending));
  const canMore = Boolean(selected && selected.searches.some((s) => !isPending(s)));

  function more() {
    if (!selected) return;
    act(
      selected.id,
      { action: 'more' },
      (b) => ({ ...b, searches: b.searches.map((s) => (isPending(s) ? s : { ...s, status: 'queued', stage: null, error: null })) }),
      'Asked for more on every search',
    );
  }

  function stop() {
    if (!selected) return;
    act(
      selected.id,
      { action: 'stop' },
      (b) => ({ ...b, searches: b.searches.map((s) => (isPending(s) ? { ...s, status: 'stopped', stage: null } : s)) }),
      'Stopped. What’s already in stays.',
    );
  }

  async function setFolder(folderId: string | null | '__new') {
    if (!selected) return;
    if (folderId === '__new') {
      const f = await newFolder();
      if (f) act(selected.id, { folderId: f.id }, (b) => ({ ...b, folderId: f.id }));
      return;
    }
    act(selected.id, { folderId }, (b) => ({ ...b, folderId }));
  }

  const width = 'mx-auto w-full max-w-[1040px] px-5 md:px-10';
  const listProps: BriefListProps = {
    briefs,
    folders,
    selectedId,
    onSelect: select,
    onNew: newBrief,
    onNewFolder: newFolder,
    onRenameFolder: renameFolder,
    onDeleteFolder: deleteFolder,
  };

  return (
    <AppShell
      fill
      panel={<BriefList {...listProps} />}
      sidebar={
        <div className="md:hidden">
          <SidebarSection title="Briefs">
            <SidebarItem label="New brief" active={false} onClick={newBrief} />
          </SidebarSection>
          <BriefGroups {...listProps} />
        </div>
      }
      title={
        selected ? (
          <BriefTitle key={selected.id} b={selected} onRename={(title) => act(selected.id, { title }, (b) => ({ ...b, title }))} />
        ) : (
          <span className="text-ink md:hidden">{PAGE_TITLE}</span>
        )
      }
      actions={
        selected ? (
          <div className="flex items-center gap-1">
            <Menu
              label="Folder"
              triggerClassName={quiet}
              trigger={
                <span className="flex items-center gap-1.5">
                  {folders.find((f) => f.id === selected.folderId)?.name ?? 'No folder'}
                  <Chevron />
                </span>
              }
              items={[
                { label: 'No folder', checked: !selected.folderId, onSelect: () => setFolder(null) },
                ...folders.map((f): MenuItem => ({ label: f.name, checked: selected.folderId === f.id, onSelect: () => setFolder(f.id) })),
                { kind: 'divider' },
                { label: 'New folder…', onSelect: () => setFolder('__new') },
              ]}
            />
            <Menu
              label="Brief actions"
              triggerClassName={`${quiet} flex w-7 items-center justify-center !px-0`}
              trigger={<Dots />}
              items={[
                {
                  label: selected.pinned ? 'Unpin' : 'Pin to top',
                  onSelect: () => act(selected.id, { pinned: !selected.pinned }, (b) => ({ ...b, pinned: !b.pinned })),
                },
                { label: 'Share…', disabled: !selected.results.length, onSelect: () => setSharing(true) },
                { label: 'More results on every search', disabled: !canMore, onSelect: more },
                { kind: 'divider' },
                { label: 'Delete brief…', onSelect: () => remove(selected) },
              ]}
            />
          </div>
        ) : (
          <button type="button" onClick={newBrief} className={`${quiet} md:hidden`}>
            New brief
          </button>
        )
      }
    >
      <div className="relative flex h-full min-w-0 flex-col">
        {selected ? (
          <>
            <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <div className={`${width} pb-16 pt-4`}>
                <motion.div key={selected.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DURATION.standard, ease: EASE_OUT }}>
                  <Thread
                    b={selected}
                    planning={planningFollowUp}
                    onSave={(r) => save(selected, r)}
                    onFeedback={(turnKey, rating) => rate(selected, turnKey, rating)}
                    onRetryFailed={(turnKey) =>
                      act(selected.id, { action: 'retry', turnKey }, (b) => ({
                        ...b,
                        searches: b.searches.map((x) => (x.status === 'failed' && x.turnKey === turnKey ? { ...x, status: 'queued', stage: null, error: null } : x)),
                      }))
                    }
                    onSearch={(s, action) =>
                      act(selected.id, { search: { key: s.key, action } }, (b) => ({
                        ...b,
                        searches:
                          action === 'remove'
                            ? b.searches.filter((x) => x.key !== s.key)
                            : b.searches.map((x) => (x.key === s.key ? { ...x, status: 'queued', stage: null, error: null } : x)),
                      }))
                    }
                  />
                </motion.div>
              </div>
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-off-white via-off-white/90 to-transparent" />
            <div className={`relative ${width} pb-5`}>
              <Composer
                mode="follow-up"
                busy={Boolean(planningFollowUp)}
                onSubmit={(text) => submitFollowUp(text)}
                onFurther={(text) => submitFollowUp(text, { further: true })}
                onLibrary={selected.searches.some((s) => s.source === 'library') ? undefined : (text) => submitFollowUp(text, { library: true })}
                inputRef={inputRef}
                running={selectedRunning}
                onStop={stop}
                onMore={canMore ? more : undefined}
              />
            </div>
          </>
        ) : planningNew ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className={`${width} flex flex-col gap-5 pb-10 pt-8`}>
                <UserMessage text={planningNew} />
                <p className="text-shimmer">Reading the brief and planning searches</p>
              </div>
            </div>
            <div className={`${width} pb-5`}>
              <Composer mode="new" busy onSubmit={submitNew} inputRef={inputRef} />
            </div>
          </>
        ) : (
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-5 pb-[12vh] md:px-10">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: DURATION.standard, ease: EASE_OUT }}
              className="w-full max-w-[760px]"
            >
              <Composer mode="new" busy={false} onSubmit={submitNew} inputRef={inputRef} />
            </motion.div>
          </div>
        )}
      </div>
      {dialog}
      {selected && <ShareDialog item={{ kind: 'research', id: selected.id, title: selected.title }} open={sharing} onClose={() => setSharing(false)} />}
    </AppShell>
  );
}

const PAGE_TITLE = 'Research';

function Chevron() {
  return (
    <svg width="9" height="9" viewBox="0 0 10 10" fill="none" aria-hidden className="text-black/40">
      <path d="M2.5 4 5 6.5 7.5 4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Dots() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
      <circle cx="3" cy="7" r="1.1" />
      <circle cx="7" cy="7" r="1.1" />
      <circle cx="11" cy="7" r="1.1" />
    </svg>
  );
}

/** The brief's title, editable in place in the top bar. */
function BriefTitle({ b, onRename }: { b: MobbinBrief; onRename: (title: string) => void }) {
  const [title, setTitle] = useState(b.title);
  useEffect(() => setTitle(b.title), [b.title]);
  return (
    <input
      value={title}
      onChange={(e) => setTitle(e.target.value)}
      onBlur={() => {
        const t = title.trim();
        if (t && t !== b.title) onRename(t);
        else setTitle(b.title);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setTitle(b.title);
          requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
        }
      }}
      aria-label="Brief title"
      spellCheck={false}
      className="-mx-1.5 w-full max-w-[560px] truncate rounded-[4px] bg-transparent px-1.5 py-0.5 text-ink transition-colors duration-150 ease-out hover:bg-black/[0.03] focus:bg-black/[0.04] focus:outline-none"
    />
  );
}

type BriefListProps = {
  briefs: MobbinBrief[];
  folders: MobbinFolder[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onNewFolder: () => void;
  onRenameFolder: (f: MobbinFolder) => void;
  onDeleteFolder: (f: MobbinFolder) => void;
};

/** The briefs column, from md up. On phones the same groups live in the sidebar. */
function BriefList(props: BriefListProps) {
  const { openSidebar } = useShell();
  const { onNew } = props;

  return (
    <aside className="hidden h-full w-[272px] shrink-0 flex-col border-r border-hairline md:flex" aria-label="Briefs">
      <div className="flex h-14 shrink-0 items-center gap-3 px-4">
        <SidebarButton onClick={openSidebar} />
        <span className="min-w-0 flex-1 truncate text-ink">{PAGE_TITLE}</span>
        <button
          type="button"
          onClick={onNew}
          className="-mr-1.5 rounded-md p-1.5 text-muted transition-colors duration-150 ease-out hover:bg-off-white-dark hover:text-ink"
          aria-label="New brief"
          title="New brief  n"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
            <path d="M9 4.5v9M4.5 9h9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6">
        <BriefGroups {...props} />
      </div>
    </aside>
  );
}

function BriefGroups({ briefs, folders, selectedId, onSelect, onNewFolder, onRenameFolder, onDeleteFolder }: BriefListProps) {
  const pinned = briefs.filter((b) => b.pinned);
  const recent = briefs.filter((b) => !b.pinned && !b.folderId);
  const row = (b: MobbinBrief) => <BriefRow key={b.id} b={b} active={b.id === selectedId} onSelect={() => onSelect(b.id)} />;
  return (
    <>
      {pinned.length > 0 && <Group title="Pinned">{pinned.map(row)}</Group>}
      {folders.map((f) => {
        const inFolder = briefs.filter((b) => !b.pinned && b.folderId === f.id);
        return (
          <Group
            key={f.id}
            title={f.name}
            action={
              <span className="flex gap-2 transition-opacity duration-150 ease-out focus-within:opacity-100 group-hover/section:opacity-100 can-hover:opacity-0">
                <button type="button" onClick={() => onRenameFolder(f)} className="hover:text-ink">
                  Rename
                </button>
                <button type="button" onClick={() => onDeleteFolder(f)} className="hover:text-ink">
                  Delete
                </button>
              </span>
            }
          >
            {inFolder.length === 0 && <li className="px-2 py-1 text-black/30">Empty</li>}
            {inFolder.map(row)}
          </Group>
        );
      })}
      <Group
        title="Recent"
        action={
          <button type="button" onClick={onNewFolder} className="transition-colors duration-150 ease-out hover:text-ink">
            + Folder
          </button>
        }
      >
        {recent.length === 0 && <li className="px-2 py-1 text-black/30">{briefs.length ? 'All filed' : 'No briefs yet'}</li>}
        {recent.map(row)}
      </Group>
    </>
  );
}

function Group({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="group/section mt-4 first:mt-2">
      <div className="mb-1 flex items-baseline justify-between gap-2 px-2 text-muted">
        <h2 className="truncate font-content italic">{title}</h2>
        {action}
      </div>
      <ul className="flex flex-col">{children}</ul>
    </section>
  );
}

function BriefRow({ b, active, onSelect }: { b: MobbinBrief; active: boolean; onSelect: () => void }) {
  const running = b.searches.some((s) => s.status === 'running');
  const queued = !running && b.searches.some((s) => s.status === 'queued');
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={active ? 'true' : undefined}
        className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-box px-2 py-1 touch:py-1.5 text-left transition-colors duration-150 ease-out ${
          active ? 'bg-black/[0.05] text-ink' : 'text-muted hover:text-ink'
        }`}
      >
        <span className="truncate">{b.title}</span>
        <AnimatePresence mode="popLayout" initial={false}>
          {running ? (
            <motion.span key="run" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex" title="Working on this">
              <span className="spinner" />
            </motion.span>
          ) : queued ? (
            <motion.span key="queue" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex" title="Queued">
              <span className="h-[7px] w-[7px] rounded-full bg-black/25" />
            </motion.span>
          ) : (
            <motion.span key="n" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="tabular-nums text-black/30">
              {b.results.length}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
    </li>
  );
}
