'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import Switch from '@/app/components/shell/Switch';
import { toast } from '@/app/components/shell/toast';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import type { AccessRequest, ShareStatus } from '@/app/lib/share-types';
import { AccessButtons } from '@/app/components/review/AccessRequests';

type Status = ShareStatus;
/** What's being shared: an item, or a research page. */
type Subject = { kind: 'item' | 'research'; id: string; title: string };
type Link = { id: string; createdAt: string; expiresAt: string; openedAt: string | null; viewUntil: string | null; status: Status; live: boolean; requests: AccessRequest[] };

const btnQuiet =
  'h-8 rounded-[6px] px-3 text-muted outline-none transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink focus-visible:bg-black/[0.06] focus-visible:text-ink';
const btnSolid = 'h-8 rounded-[6px] bg-ink px-3 text-off-white transition-colors duration-150 ease-out hover:bg-ink/90 disabled:opacity-40';

const DOT: Record<Status, string> = {
  waiting: 'bg-yellow-400',
  open: 'bg-green-500',
  expired: 'bg-black/20',
  ended: 'bg-black/20',
  revoked: 'bg-black/20',
};

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function describe(l: Link) {
  switch (l.status) {
    case 'waiting':
      return `Not opened yet · expires ${when(l.expiresAt)}`;
    case 'open':
      return `Opened ${when(l.openedAt!)} · viewable until ${when(l.viewUntil!)}`;
    case 'ended':
      return `Opened ${when(l.openedAt!)} · finished`;
    case 'expired':
      return `Never opened · expired ${when(l.expiresAt)}`;
    case 'revoked':
      return l.openedAt ? `Opened ${when(l.openedAt)} · revoked` : 'Revoked';
  }
}

/**
 * Share… on an item or a research page: make a one-time link (copied straight away; it's only ever shown
 * here, once), and see or revoke the links already made for it.
 */
export default function ShareDialog({ item, open, onClose }: { item: Subject; open: boolean; onClose: () => void }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="share"
          className="fixed inset-0 z-[90] flex items-start justify-center bg-shade/[0.14] px-4 pt-[14vh] text-[14px] leading-[1.4] text-ink"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal
            aria-label={`Share “${item.title}”`}
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.99, transition: { duration: DURATION.fast * 0.7 } }}
            transition={{ duration: DURATION.standard, ease: EASE_OUT }}
            className="max-h-[calc(100dvh-22vh)] w-full max-w-[460px] overflow-y-auto rounded-[12px] border border-black/[0.08] bg-off-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_24px_64px_-20px_rgba(0,0,0,0.3)]"
          >
            <Body item={item} onClose={onClose} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function Body({ item, onClose }: { item: Subject; onClose: () => void }) {
  const [links, setLinks] = useState<Link[] | null>(null);
  const [fresh, setFresh] = useState<{ id: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const research = item.kind === 'research';
  const [withBrief, setWithBrief] = useState(true);
  const urlRef = useRef<HTMLInputElement>(null);
  const makeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/share?${item.kind === 'research' ? 'briefId' : 'itemId'}=${encodeURIComponent(item.id)}`)
      .then((r) => (r.ok ? r.json() : { links: [] }))
      .then((j) => live && setLinks(j.links ?? []))
      .catch(() => live && setLinks([]));
    makeRef.current?.focus();
    return () => {
      live = false;
    };
  }, [item.id, item.kind]);

  // Esc closes; the page's own shortcuts stay quiet behind the dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (!(e.target as HTMLElement | null)?.closest?.('input, textarea')) e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied');
    } catch {
      urlRef.current?.select();
      toast('Select the link and copy it');
    }
  }

  async function make() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(research ? { briefId: item.id, withBrief } : { itemId: item.id }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Couldn’t make a link');
      setFresh({ id: j.link.id, url: j.url });
      setLinks((l) => [j.link as Link, ...(l ?? [])]);
      await copy(j.url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Couldn’t make a link');
    } finally {
      setBusy(false);
    }
  }

  async function revoke(l: Link) {
    const before = links;
    setLinks((list) => list?.map((x) => (x.id === l.id ? { ...x, status: 'revoked', live: false } : x)) ?? null);
    if (fresh?.id === l.id) setFresh(null);
    const res = await fetch('/api/share', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: l.id }) }).catch(() => null);
    if (!res?.ok) {
      setLinks(before);
      toast.error('Couldn’t revoke the link');
    } else toast('Link revoked');
  }

  const answered = (link: string, id: string, status: AccessRequest['status']) =>
    setLinks((list) => list?.map((x) => (x.id === link ? { ...x, requests: x.requests.map((r) => (r.id === id ? { ...r, status } : r)) } : x)) ?? null);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <p className="font-content text-[16px] leading-[1.35]">Share “{item.title}”</p>
        <p className="text-muted">
          {research
            ? 'A link for one person. The first browser to open it can read it as a printed brief, for 24 hours: what was asked, how it was looked for, and what turned up. Results that arrive later show up too. If nobody opens it, it expires in 7 days. Requests for more time wait in Review.'
            : 'A link for one person. The first browser to open it can see this item, without the notes on it, for 24 hours. If nobody opens it, it expires in 7 days. Requests for more time wait in Review.'}
        </p>
      </div>

      <AnimatePresence initial={false} mode="popLayout">
        {fresh ? (
          <motion.div
            key="fresh"
            initial={{ opacity: 0, y: 4, filter: 'blur(2px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ duration: DURATION.standard, ease: EASE_OUT }}
            className="flex flex-col gap-1.5"
          >
            <div className="flex items-center gap-1.5">
              <input
                ref={urlRef}
                readOnly
                value={fresh.url}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Share link"
                className="h-8 min-w-0 flex-1 rounded-[6px] border border-black/[0.1] bg-surface px-2 text-[13px] text-ink outline-none focus:border-black/[0.2]"
              />
              <button type="button" className={btnSolid} onClick={() => copy(fresh.url)}>
                Copy
              </button>
            </div>
            <p className="text-muted">Copied. It’s only shown now, so send it before closing this.</p>
          </motion.div>
        ) : (
          <motion.div key="make" exit={{ opacity: 0 }} transition={{ duration: DURATION.fast }} className="flex items-center justify-end gap-1.5">
            {research && (
              <span className="mr-auto">
                <Switch checked={withBrief} onChange={setWithBrief} label="Include the brief" title="Show the brief’s own words and the pictures it started from" />
              </span>
            )}
            {research && (
              <a href={`/research/paper/${encodeURIComponent(item.id)}${withBrief ? '' : '?brief=0'}`} target="_blank" rel="noopener" className={`${btnQuiet} leading-8`}>
                Preview ↗
              </a>
            )}
            <button type="button" className={btnQuiet} onClick={onClose}>
              Cancel
            </button>
            <button ref={makeRef} type="button" className={btnSolid} onClick={make} disabled={busy}>
              {busy ? 'Making…' : 'Make link'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {links && links.length > 0 && (
        <div className="flex flex-col border-t border-hairline pt-3">
          <p className="pb-1 font-content italic text-muted">{research ? 'Links for this research' : 'Links for this item'}</p>
          <ul className="flex flex-col">
            {links.map((l) => (
              <li key={l.id} className="py-1.5">
                <div className="flex items-center gap-2.5">
                  <span aria-hidden className={`h-[7px] w-[7px] shrink-0 rounded-full ${DOT[l.status]} ${l.status === 'waiting' ? 'animate-pulse' : ''}`} />
                  <span className={`min-w-0 flex-1 ${l.status === 'waiting' || l.status === 'open' ? 'text-ink' : 'text-muted'}`}>{describe(l)}</span>
                  {l.live && (
                    <button
                      type="button"
                      onClick={() => revoke(l)}
                      className="-mr-1.5 h-7 shrink-0 rounded-box px-1.5 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink"
                    >
                      Revoke
                    </button>
                  )}
                </div>
                {l.status !== 'revoked' && l.requests.map((r) => <Asked key={r.id} r={r} onAnswer={(status) => answered(l.id, r.id, status)} />)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {fresh && (
        <div className="-mt-1 flex justify-end">
          <button type="button" className={btnQuiet} onClick={onClose}>
            Done
          </button>
        </div>
      )}
    </div>
  );
}

/** Someone who asked for access through a link, and what came of it. */
function Asked({ r, onAnswer }: { r: AccessRequest; onAnswer: (status: AccessRequest['status']) => void }) {
  const over = r.viewUntil && Date.parse(r.viewUntil) < Date.now();
  const state =
    r.status === 'declined' ? 'declined' : r.status === 'pending' ? 'asks for access' : !r.viewUntil ? 'approved, not opened yet' : over ? 'finished' : `viewable until ${when(r.viewUntil)}`;
  return (
    <div className="ml-[17px] mt-1 flex items-start gap-2.5">
      <div className={`min-w-0 flex-1 ${r.status === 'pending' ? 'text-ink' : 'text-muted'}`}>
        <p className="break-words">
          {r.name} · {state}
        </p>
        {r.status === 'pending' && r.note && <p className="whitespace-pre-line break-words font-content italic text-muted">{r.note}</p>}
      </div>
      {r.status === 'pending' && <AccessButtons request={r} onAnswer={onAnswer} />}
    </div>
  );
}
