'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from '@/app/components/shell/toast';
import { collectionTitle } from '@/app/lib/collection-page';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

const btnQuiet =
  'h-8 rounded-[6px] px-3 text-muted outline-none transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink focus-visible:bg-black/[0.06] focus-visible:text-ink';
const btnSolid = 'h-8 rounded-[6px] bg-ink px-3 text-off-white transition-colors duration-150 ease-out hover:bg-ink/90 disabled:opacity-40';

type State = { on: boolean; url: string | null };
type Subject = { id: string; slug: string; name: string; shared: boolean };

/** Share on a collection: green and “Shared” while its link works, so nothing's added to one by accident. */
export function CollectionShareButton({ collection, onChanged, page = true }: { collection: Subject; onChanged: (on: boolean) => void; /** Offer the page itself, when this isn't already it. */ page?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex h-7 shrink-0 items-center gap-1.5 rounded-box border px-2 transition-colors duration-150 ease-out ${
          collection.shared ? 'border-black/[0.16] text-ink' : 'border-black/[0.08] text-muted hover:border-black/[0.16] hover:text-ink'
        }`}
        title={collection.shared ? 'Anyone with the link can see this collection' : 'Make a link to this collection'}
      >
        {collection.shared && <span aria-hidden className="h-[7px] w-[7px] rounded-full bg-green-500" />}
        {collection.shared ? 'Shared' : 'Share'}
      </button>
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                key="share"
                className="fixed inset-0 z-[90] flex items-start justify-center bg-shade/[0.14] px-4 pt-[14vh] text-[14px] leading-[1.4] text-ink"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: DURATION.fast, ease: EASE_OUT }}
                onPointerDown={(e) => e.target === e.currentTarget && setOpen(false)}
              >
                <motion.div
                  role="dialog"
                  aria-modal
                  aria-label={`Share “${collectionTitle(collection.name)}”`}
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.99, transition: { duration: DURATION.fast * 0.7 } }}
                  transition={{ duration: DURATION.standard, ease: EASE_OUT }}
                  className="w-full max-w-[460px] rounded-[12px] border border-black/[0.08] bg-off-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_24px_64px_-20px_rgba(0,0,0,0.3)]"
                >
                  <Body collection={collection} page={page} onChanged={onChanged} onClose={() => setOpen(false)} />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}

function Body({ collection, page, onChanged, onClose }: { collection: Subject; page: boolean; onChanged: (on: boolean) => void; onClose: () => void }) {
  const [state, setState] = useState<State | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const url = '/api/library-collections/share';

  useEffect(() => {
    let live = true;
    fetch(`${url}?id=${encodeURIComponent(collection.id)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => live && setState(j))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [collection.id]);

  // Esc closes; the page's own shortcuts stay quiet behind the dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (!(e.target as HTMLElement | null)?.closest?.('input')) e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Link copied');
    } catch {
      field.current?.select();
      toast('Select the link and copy it');
    }
  }
  async function send(method: 'POST' | 'DELETE') {
    if (busy) return null;
    setBusy(true);
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: collection.id }) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      toast.error(method === 'POST' ? 'Couldn’t make a link' : 'Couldn’t turn the link off');
      return null;
    }
    const next = (await res.json()) as State;
    setState(next);
    onChanged(next.on);
    return next;
  }

  const pageLink = page && (
    <Link href={`/collections/${collection.slug}`} className={`${btnQuiet} -ml-3 mr-auto flex items-center`}>
      See the page
    </Link>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <p className="font-content">Share “{collectionTitle(collection.name)}”</p>
        <p className="text-muted">
          One link, for anyone who has it, until it’s turned off. It shows the introduction and everything in the collection, with the notes on each design, and keeps up as anything changes. The description stays private.
        </p>
      </div>

      {failed && <p>Couldn’t look up the link. Close this and try again.</p>}
      {state?.on && state.url && (
        <div className="flex items-center gap-1.5">
          <input
            ref={field}
            readOnly
            value={state.url}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Link to the collection"
            className="h-8 min-w-0 flex-1 rounded-[6px] border border-black/[0.1] bg-surface px-2 text-ink outline-none focus:border-black/[0.2]"
          />
          <button type="button" className={btnSolid} onClick={() => copy(state.url!)}>
            Copy
          </button>
        </div>
      )}
      {state?.on && !state.url && <p>The link works, but it was made on another copy of the site and can’t be shown here. Turning it off and making a new one replaces it.</p>}

      <div className="flex items-center justify-end gap-1.5">
        {pageLink}
        {state?.on ? (
          <>
            <button type="button" className={btnQuiet} disabled={busy} onClick={async () => (await send('DELETE')) && toast('Link turned off')} title="It stops working at once. Making one again gives a new link.">
              Turn off
            </button>
            <button type="button" className={btnQuiet} onClick={onClose}>
              Done
            </button>
          </>
        ) : (
          <>
            <button type="button" className={btnQuiet} onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className={btnSolid}
              disabled={busy || !state}
              onClick={async () => {
                const next = await send('POST');
                if (next?.url) await copy(next.url);
              }}
            >
              {busy ? 'Making…' : 'Make link'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
