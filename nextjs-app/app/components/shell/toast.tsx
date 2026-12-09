'use client';

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

/**
 * The library's own toasts: one small inverted pill, bottom center (top on a phone, clear
 * of the dock). A new message replaces the one showing rather than stacking, and the pill
 * reshapes around it, so "Copying image…" turns into "Image copied as PNG" in place.
 * Status reads from a dot in the research palette: green done, red failed, grey working.
 * Hover holds it; click or swipe it away.
 *
 * Same calls as before: toast(), toast.success(), .error(), .loading(), .promise(), .dismiss().
 */

type Kind = 'default' | 'success' | 'error' | 'loading';
type Action = { label: string; onClick: () => void };
type Options = { id?: string | number; description?: React.ReactNode; duration?: number; action?: Action };
type Toast = { id: string | number; kind: Kind; message: React.ReactNode; description?: React.ReactNode; duration: number; action?: Action; v: number };

const DEFAULT_MS = 2600;
const ERROR_MS = 6000;

let current: Toast | null = null;
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function show(kind: Kind, message: React.ReactNode, o: Options = {}) {
  const id = o.id ?? `t${++seq}`;
  current = {
    id,
    kind,
    message,
    description: o.description,
    action: o.action,
    duration: o.duration ?? (kind === 'loading' ? Infinity : kind === 'error' ? ERROR_MS : DEFAULT_MS),
    v: ++seq,
  };
  emit();
  return id;
}

type Msg<T> = React.ReactNode | ((v: T) => React.ReactNode);
const resolve = <T,>(m: Msg<T>, v: T) => (typeof m === 'function' ? (m as (v: T) => React.ReactNode)(v) : m);

export const toast = Object.assign((message: React.ReactNode, o?: Options) => show('default', message, o), {
  success: (message: React.ReactNode, o?: Options) => show('success', message, o),
  error: (message: React.ReactNode, o?: Options) => show('error', message, o),
  loading: (message: React.ReactNode, o?: Options) => show('loading', message, o),
  promise<T>(p: Promise<T>, m: { loading: React.ReactNode; success: Msg<T>; error: Msg<unknown> }) {
    const id = show('loading', m.loading);
    p.then(
      (v) => current?.id === id && show('success', resolve(m.success, v), { id }),
      (e) => current?.id === id && show('error', resolve(m.error, e), { id }),
    );
    return id;
  },
  dismiss(id?: string | number) {
    if (!current || (id !== undefined && current.id !== id)) return;
    current = null;
    emit();
  },
});

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function useIsPhone() {
  return useSyncExternalStore(
    (l) => {
      const m = window.matchMedia('(max-width: 639px)');
      m.addEventListener('change', l);
      return () => m.removeEventListener('change', l);
    },
    () => window.matchMedia('(max-width: 639px)').matches,
    () => false,
  );
}

const DOT: Record<Exclude<Kind, 'default'>, string> = {
  success: 'bg-green-500',
  error: 'bg-red-500',
  loading: 'bg-off-white/45 animate-pulse',
};

export function Toaster() {
  const t = useSyncExternalStore(subscribe, () => current, () => null);
  const [held, setHeld] = useState(false);
  const reduce = useReducedMotion();
  const phone = useIsPhone();
  const timer = useRef<number | undefined>(undefined);

  // Time out, unless the pointer is resting on it.
  useEffect(() => {
    window.clearTimeout(timer.current);
    if (!t || held || !Number.isFinite(t.duration)) return;
    const id = t.id;
    timer.current = window.setTimeout(() => toast.dismiss(id), t.duration);
    return () => window.clearTimeout(timer.current);
  }, [t, held]);
  useEffect(() => {
    if (!t) setHeld(false);
  }, [t]);

  const from = phone ? -10 : 10;
  const transition = { duration: DURATION.standard, ease: EASE_OUT };

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-[max(12px,env(safe-area-inset-top))] z-[70] flex justify-center px-4 sm:bottom-5 sm:top-auto"
      role={t?.kind === 'error' ? 'alert' : 'status'}
      aria-live={t?.kind === 'error' ? 'assertive' : 'polite'}
    >
      <AnimatePresence>
        {t && (
          <motion.div
            key="toast"
            layout
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: from, scale: 0.94, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: from * 0.6, scale: 0.97, filter: 'blur(2px)' }}
            transition={{ ...transition, layout: { duration: DURATION.panel, ease: EASE_OUT } }}
            style={{ borderRadius: 18 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: phone ? 0.6 : 0.1, bottom: phone ? 0.1 : 0.6 }}
            onDragEnd={(_, info) => {
              if ((phone && info.offset.y < -16) || (!phone && info.offset.y > 16)) toast.dismiss(t.id);
            }}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setHeld(true)}
            onPointerLeave={() => setHeld(false)}
            onClick={(e) => {
              if (!(e.target as HTMLElement).closest('button')) toast.dismiss(t.id);
            }}
            className="pointer-events-auto flex min-h-9 max-w-[min(100%,460px)] cursor-default select-none items-center overflow-hidden bg-ink text-[13px] leading-[1.35] text-off-white shadow-[0_1px_2px_rgba(0,0,0,0.12),0_12px_32px_-10px_rgba(0,0,0,0.45)]"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={t.v}
                layout="position"
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4, filter: 'blur(3px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4, filter: 'blur(3px)' }}
                transition={transition}
                className={`flex items-center gap-2.5 py-2 ${t.kind === 'default' ? 'pl-3.5' : 'pl-3'} ${t.action ? 'pr-1.5' : 'pr-3.5'}`}
              >
                {t.kind !== 'default' && <span aria-hidden className={`h-[7px] w-[7px] shrink-0 rounded-full ${DOT[t.kind]}`} />}
                <span className="min-w-0">
                  <span>{t.message}</span>
                  {t.description && <span className="text-off-white/60"> {t.description}</span>}
                </span>
                {t.action && (
                  <button
                    type="button"
                    onClick={() => {
                      t.action!.onClick();
                      toast.dismiss(t.id);
                    }}
                    className="h-6 shrink-0 rounded-full bg-off-white/[0.14] px-2.5 transition-colors duration-150 ease-out hover:bg-off-white/[0.24]"
                  >
                    {t.action.label}
                  </button>
                )}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
