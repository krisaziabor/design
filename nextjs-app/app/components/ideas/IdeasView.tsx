'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import AppShell from '@/app/components/shell/AppShell';
import Menu from '@/app/components/shell/Menu';
import { useDialogs } from '@/app/components/shell/Dialog';
import { IDEA_SAVED_EVENT, openIdeaCapture } from '@/app/components/shell/IdeaCapture';
import type { Idea, IdeaStatus } from '@/app/lib/ideas';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

const KIND_LABEL = { feature: 'Feature', fix: 'Fix', polish: 'Polish' } as const;

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * One idea as Markdown, ready to paste into a prompt: what it says, where it was left
 * (full link), the item that page was showing, and its id for ticking it off.
 */
function ideaMarkdown(i: Idea) {
  const lines = [`### ${KIND_LABEL[i.kind]} · ${formatDate(i.createdAt)}`, '', i.text.trim(), ''];
  if (i.page) lines.push(`**Page:** ${window.location.origin}${i.page}`);
  if (i.item) {
    const where = [
      i.item.type,
      i.item.collections.length ? `in ${i.item.collections.join(', ')}` : null,
    ]
      .filter(Boolean)
      .join(', ');
    lines.push(`**Item:** ${i.item.title}${where ? ` (${where})` : ''}`);
    if (i.item.source) lines.push(`**Source:** ${i.item.source}`);
  }
  lines.push(`**Idea:** \`${i.id}\`${i.status === 'done' ? ' (done)' : ''}`);
  return lines.join('\n');
}

async function copyIdeas(list: Idea[]) {
  try {
    await navigator.clipboard.writeText(list.map(ideaMarkdown).join('\n\n---\n\n'));
    toast.success(list.length === 1 ? 'Idea copied' : `${list.length} ideas copied`);
  } catch {
    toast.error('Couldn’t copy');
  }
}

async function send(method: string, body: unknown) {
  const res = await fetch('/api/ideas', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok)
    throw new Error((await res.json().catch(() => ({}))).error ?? 'Something went wrong');
}

/** /ideas: notes left from anywhere on the site (press i), to build later. */
export default function IdeasView({ ideas: initial }: { ideas: Idea[] }) {
  const router = useRouter();
  const [ideas, setIdeas] = useState(initial);
  useEffect(() => setIdeas(initial), [initial]);
  const { confirm, form, dialog } = useDialogs();

  // New ideas (saved here, or on another computer) show up without a reload.
  useEffect(() => {
    const refresh = () => router.refresh();
    window.addEventListener(IDEA_SAVED_EVENT, refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener(IDEA_SAVED_EVENT, refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [router]);

  const doing = ideas.filter((i) => i.status === 'doing');
  const open = ideas.filter((i) => i.status === 'open');
  const done = ideas.filter((i) => i.status === 'done');

  /** The tick box: done, or back to open. */
  const toggle = (i: Idea) => setStatus(i, i.status === 'done' ? 'open' : 'done');

  async function setStatus(i: Idea, status: IdeaStatus) {
    setIdeas((list) =>
      list.map((x) =>
        x.id === i.id
          ? { ...x, status, doneAt: status === 'done' ? new Date().toISOString() : null }
          : x
      )
    );
    try {
      await send('PATCH', { id: i.id, status });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Couldn’t update');
      setIdeas(initial);
    }
  }

  async function edit(i: Idea) {
    const v = await form({
      title: 'Edit idea',
      fields: [
        { name: 'text', label: '', value: i.text, multiline: true, required: true },
        {
          name: 'kind',
          label: '',
          value: i.kind,
          options: Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label })),
        },
      ],
    });
    if (!v) return;
    setIdeas((list) =>
      list.map((x) =>
        x.id === i.id ? { ...x, text: v.text.trim(), kind: v.kind as Idea['kind'] } : x
      )
    );
    try {
      await send('PATCH', { id: i.id, text: v.text, kind: v.kind });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Couldn’t save');
    }
  }

  async function remove(i: Idea) {
    const ok = await confirm({
      title: 'Delete this idea?',
      body: i.text.slice(0, 160),
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    setIdeas((list) => list.filter((x) => x.id !== i.id));
    try {
      await send('DELETE', { id: i.id });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Couldn’t delete');
    }
  }

  const row = (i: Idea) => (
    <motion.li
      key={i.id}
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: DURATION.fast, ease: EASE_OUT }}
      className="grid grid-cols-[20px_1fr_auto] items-start gap-3 border-b border-hairline py-3"
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={i.status === 'done'}
        aria-label={i.status === 'done' ? 'Reopen' : 'Mark done'}
        onClick={() => toggle(i)}
        className={`relative mt-[3px] flex h-[15px] w-[15px] items-center before:absolute before:-inset-3 before:content-[''] can-hover:before:-inset-1 justify-center rounded-[4px] border transition-colors duration-150 ease-out ${
          i.status === 'done'
            ? 'border-ink bg-ink text-off-white'
            : 'border-black/25 hover:border-black/50'
        }`}
      >
        {i.status === 'doing' && <span className="h-[5px] w-[5px] rounded-full bg-ink/70" aria-hidden />}
        {i.status === 'done' && (
          <svg width="9" height="9" viewBox="0 0 12 12" fill="none" aria-hidden>
            <path
              d="M2.5 6.2 5 8.5l4.5-5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </button>
      <div className="min-w-0">
        <p
          className={`whitespace-pre-line leading-[1.5] ${i.status === 'done' ? 'text-muted line-through decoration-black/20' : ''}`}
        >
          {i.text}
        </p>
        <p className="mt-1 flex flex-wrap gap-x-2 text-muted">
          <span>{KIND_LABEL[i.kind]}</span>
          <span className="text-black/25">·</span>
          <span>{formatDate(i.createdAt)}</span>
          {i.page && (
            <>
              <span className="text-black/25">·</span>
              <Link
                href={i.page}
                className="truncate underline decoration-black/15 underline-offset-[3px] hover:text-ink hover:decoration-black/40"
              >
                {i.page}
              </Link>
            </>
          )}
        </p>
      </div>
      <div className="-my-0.5 flex items-center">
        <button
          type="button"
          onClick={() => copyIdeas([i])}
          aria-label="Copy idea"
          title="Copy as Markdown, with its page and item"
          className="flex h-7 w-7 items-center justify-center rounded-box text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink"
        >
          <CopyIcon />
        </button>
        <Menu
          label="Idea actions"
          items={[
            i.status === 'doing'
              ? { label: 'Back to Open', onSelect: () => setStatus(i, 'open') }
              : { label: 'Move to In progress', onSelect: () => setStatus(i, 'doing') },
            { kind: 'divider' },
            { label: 'Edit…', onSelect: () => edit(i) },
            { label: 'Delete…', onSelect: () => remove(i) },
          ]}
          triggerClassName="flex h-7 w-7 items-center justify-center rounded-box text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink"
          trigger={
            <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
              <circle cx="3" cy="7" r="1.1" />
              <circle cx="7" cy="7" r="1.1" />
              <circle cx="11" cy="7" r="1.1" />
            </svg>
          }
        />
      </div>
    </motion.li>
  );

  return (
    <AppShell
      title="Ideas"
      actions={
        <div className="flex items-center gap-1">
          {doing.length + open.length > 1 && (
            <button
              type="button"
              onClick={() => copyIdeas([...doing, ...open])}
              className="rounded-box px-1.5 py-0.5 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink"
              title="Copy every idea not yet done as Markdown"
            >
              Copy all
            </button>
          )}
          <button
            type="button"
            onClick={openIdeaCapture}
            className="rounded-box px-1.5 py-0.5 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink"
            title="Leave an idea  i"
          >
            + New idea
          </button>
        </div>
      }
    >
      <div className="mx-auto max-w-[720px] px-4 pb-24 pt-4 text-[14px] leading-[1.4] md:px-6">
        <p className="max-w-[60ch] text-muted">
          Notes for later, left from anywhere on the site with{' '}
          <kbd className="font-sans text-ink">i</kbd>. Each keeps the page it was written on.
        </p>
        {doing.length > 0 && (
          <section className="mt-8">
            <p className="mb-3 font-content italic text-muted">
              In progress <span className="not-italic tabular-nums text-black/30">{doing.length}</span>
            </p>
            <ul className="border-t border-hairline">
              <AnimatePresence initial={false}>{doing.map(row)}</AnimatePresence>
            </ul>
          </section>
        )}
        <section className={doing.length ? 'mt-10' : 'mt-8'}>
          <p className="mb-3 font-content italic text-muted">
            Open <span className="not-italic tabular-nums text-black/30">{open.length}</span>
          </p>
          <ul className="border-t border-hairline">
            <AnimatePresence initial={false}>{open.map(row)}</AnimatePresence>
            {open.length === 0 && (
              <li className="py-3 text-muted">Nothing open. Press i on any page to add one.</li>
            )}
          </ul>
        </section>
        {done.length > 0 && (
          <section className="mt-10">
            <p className="mb-3 font-content italic text-muted">
              Done <span className="not-italic tabular-nums text-black/30">{done.length}</span>
            </p>
            <ul className="border-t border-hairline">
              <AnimatePresence initial={false}>{done.map(row)}</AnimatePresence>
            </ul>
          </section>
        )}
      </div>
      {dialog}
    </AppShell>
  );
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <rect x="4.5" y="4.5" width="7" height="7" rx="1.5" stroke="currentColor" />
      <path d="M9.5 2.5h-6a1 1 0 0 0-1 1v6" stroke="currentColor" strokeLinecap="round" />
    </svg>
  );
}
