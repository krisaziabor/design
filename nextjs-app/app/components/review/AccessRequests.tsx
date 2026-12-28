'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from '@/app/components/shell/toast';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import type { AccessRequest, PendingAccess } from '@/app/lib/share-types';
import { setAccessCount } from './store';

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** People asking to see something shared for longer, or again. Nothing shows when nobody is. */
export default function AccessRequests({ initial }: { initial: PendingAccess[] }) {
  const [list, setList] = useState(initial);
  /** Answered here, so a list fetched just before doesn't bring them back. */
  const answered = useRef(new Set<string>());

  useEffect(() => setAccessCount({ count: list.length, latest: list[0]?.askedAt ?? null }), [list]);
  useEffect(() => {
    const look = async () => {
      if (document.visibilityState !== 'visible') return;
      const res = await fetch('/api/share/requests').catch(() => null);
      if (!res?.ok) return;
      const { requests } = (await res.json()) as { requests: PendingAccess[] };
      setList(requests.filter((r) => !answered.current.has(r.id)));
    };
    window.addEventListener('focus', look);
    return () => window.removeEventListener('focus', look);
  }, []);

  return (
    <AnimatePresence initial={false}>
      {list.length > 0 && (
        <motion.section
          key="access"
          aria-label="Access requests"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: DURATION.standard, ease: EASE_OUT }}
          className="max-w-[720px] overflow-hidden"
        >
          <h2 className="font-content italic text-muted">Access requests</h2>
          <ul className="mb-10 mt-1 flex flex-col">
            {list.map((r) => (
              <li key={r.id} className="flex items-start gap-4 border-b border-hairline py-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words">
                    {r.name} <span className="text-muted">asks to see</span>{' '}
                    <Link href={r.href} className="underline decoration-black/20 underline-offset-[3px] transition-colors duration-150 ease-out hover:decoration-ink">
                      {r.title}
                    </Link>
                  </p>
                  {r.note && <p className="mt-0.5 whitespace-pre-line break-words font-content text-ink/80">{r.note}</p>}
                  <p className="mt-0.5 text-muted">
                    {when(r.askedAt)} · {r.sameBrowser ? 'the browser that opened the link' : 'not the browser that opened the link'}
                  </p>
                </div>
                <AccessButtons
                  request={r}
                  onAnswer={() => {
                    answered.current.add(r.id);
                    setList((l) => l.filter((x) => x.id !== r.id));
                  }}
                />
              </li>
            ))}
          </ul>
        </motion.section>
      )}
    </AnimatePresence>
  );
}

/** Approve or Decline. Also in the share dialog, beside the link it was asked through. */
export function AccessButtons({ request, onAnswer }: { request: Pick<AccessRequest, 'id' | 'name'>; onAnswer: (status: 'approved' | 'declined') => void }) {
  const [busy, setBusy] = useState(false);
  async function answer(approve: boolean) {
    setBusy(true);
    const res = await fetch('/api/share/requests', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: request.id, approve }),
    }).catch(() => null);
    if (res?.ok) {
      toast(approve ? `Approved. The same link gives ${request.name} 24 more hours` : `Declined ${request.name}’s request`);
      onAnswer(approve ? 'approved' : 'declined');
      return;
    }
    setBusy(false);
    const j = await res?.json().catch(() => null);
    toast.error(j?.error || 'Couldn’t answer that');
  }
  return (
    <span className="flex shrink-0 items-center gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => answer(false)}
        className="h-7 rounded-box px-2 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink disabled:opacity-40"
      >
        Decline
      </button>
      <button type="button" disabled={busy} onClick={() => answer(true)} className="h-7 rounded-box bg-ink px-2.5 text-off-white transition-opacity duration-150 ease-out disabled:opacity-40">
        Approve
      </button>
    </span>
  );
}
