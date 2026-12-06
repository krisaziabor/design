'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import type { LibraryTypeDef } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

const OPEN_DELAY_MS = 280;
const CLOSE_DELAY_MS = 140;
const CARD_WIDTH = 320;

export type HoverTarget =
  | { kind: 'type'; type: LibraryTypeDef }
  | { kind: 'note'; title: string; body: string | null };

type Placement = 'below' | 'right';

/**
 * Hover definitions for filter pills and sidebar items. One card for the whole page,
 * positioned from the hovered element's rect (so it isn't clipped by scrolling rows).
 * Stays open while the pointer is on the card, so its "All definitions" link is reachable.
 */
export function useDefinitionHover() {
  const [state, setState] = useState<{ target: HoverTarget; rect: DOMRect; placement: Placement } | null>(null);
  const openTimer = useRef<number>();
  const closeTimer = useRef<number>();

  const clear = () => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
  };

  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = state !== null;
  }, [state]);

  const show = useCallback((el: HTMLElement, target: HoverTarget, placement: Placement = 'below') => {
    clear();
    const open = () => setState({ target, rect: el.getBoundingClientRect(), placement });
    // Once a card is showing, moving between pills swaps it immediately.
    if (isOpen.current) open();
    else openTimer.current = window.setTimeout(open, OPEN_DELAY_MS);
  }, []);

  const hide = useCallback(() => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setState(null), CLOSE_DELAY_MS);
  }, []);

  const keep = useCallback(() => window.clearTimeout(closeTimer.current), []);
  const close = useCallback(() => {
    clear();
    setState(null);
  }, []);

  useEffect(() => {
    const onScroll = () => setState(null);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      clear();
    };
  }, []);

  /** Props for the element that triggers the card. */
  const bind = useCallback(
    (target: HoverTarget | null, placement: Placement = 'below') =>
      target
        ? {
            onMouseEnter: (e: React.MouseEvent<HTMLElement>) => show(e.currentTarget, target, placement),
            onMouseLeave: hide,
            onFocus: (e: React.FocusEvent<HTMLElement>) => show(e.currentTarget, target, placement),
            onBlur: hide,
          }
        : {},
    [hide, show],
  );

  return { state, bind, keep, hide, close };
}

export default function DefinitionCard({
  state,
  onKeep,
  onLeave,
  onOpenDictionary,
}: {
  state: ReturnType<typeof useDefinitionHover>['state'];
  onKeep: () => void;
  onLeave: () => void;
  onOpenDictionary: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => setMounted(true), []);

  useLayoutEffect(() => {
    if (!state) return;
    const { rect, placement } = state;
    const h = ref.current?.offsetHeight ?? 160;
    let left = placement === 'right' ? rect.right + 8 : rect.left;
    let top = placement === 'right' ? rect.top - 6 : rect.bottom + 6;
    left = Math.max(8, Math.min(left, window.innerWidth - CARD_WIDTH - 8));
    if (top + h > window.innerHeight - 8) top = Math.max(8, window.innerHeight - h - 8);
    setPos({ left, top });
  }, [state]);

  if (!mounted) return null;
  const target = state?.target;
  const key = target ? (target.kind === 'type' ? target.type.id : target.title) : 'none';

  return createPortal(
    <AnimatePresence>
      {target && (
        <motion.div
          ref={ref}
          key="definition"
          role="tooltip"
          className="fixed z-[65] rounded-[6px] border border-hairline bg-off-white/95 p-3 text-[14px] leading-[1.4] text-ink shadow-[0_12px_32px_-12px_rgba(0,0,0,0.22)] backdrop-blur-md"
          style={{ left: pos.left, top: pos.top, width: CARD_WIDTH }}
          initial={{ opacity: 0, y: -2 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
          transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          onMouseEnter={onKeep}
          onMouseLeave={onLeave}
        >
          <motion.div key={key} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} transition={{ duration: 0.12 }}>
            {target.kind === 'type' ? (
              <TypeBody type={target.type} onOpenDictionary={onOpenDictionary} />
            ) : (
              <>
                <p className="font-content">{target.title}</p>
                {target.body && <p className="mt-1 text-muted">{target.body}</p>}
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function TypeBody({ type, onOpenDictionary }: { type: LibraryTypeDef; onOpenDictionary: () => void }) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-content">{type.name}</p>
        <span className="tabular-nums text-muted">{type.count}</span>
      </div>
      {type.summary && <p className="mt-1 text-muted">{type.summary}</p>}
      <dl className="mt-3 grid grid-cols-[76px_1fr] gap-x-3 gap-y-1.5">
        {type.unit && <Row label="Unit" value={type.unit} />}
        {type.verb && <Row label="Someone…" value={type.verb} />}
        {type.referenceFor && <Row label="For" value={type.referenceFor} />}
      </dl>
      <button
        type="button"
        onClick={onOpenDictionary}
        className="mt-3 -mx-1 px-1 text-muted hover:text-ink transition-colors duration-150 ease-out"
      >
        All definitions →
      </button>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd>{value}</dd>
    </>
  );
}
