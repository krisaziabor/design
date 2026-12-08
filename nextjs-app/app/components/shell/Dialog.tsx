'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

/* ─────────────────────────────────────────────────────────
 * DIALOG
 *
 * The app's own modal, in place of the browser's prompt() and confirm().
 * A centered card over a light scrim; Esc or a click away cancels, Enter
 * confirms. `useDialogs()` gives promise-based confirm / prompt / form helpers
 * plus the node to render once.
 * ───────────────────────────────────────────────────────── */

export type FieldSpec = {
  name: string;
  label: string;
  value?: string;
  placeholder?: string;
  /** Multi-line text. */
  multiline?: boolean;
  /** A choice between a few options, shown as a segmented control. */
  options?: { value: string; label: string }[];
  /** Hint under the field. */
  hint?: string;
  required?: boolean;
};

type Request =
  | {
      kind: 'confirm';
      title: string;
      body?: React.ReactNode;
      confirmLabel: string;
      destructive?: boolean;
      resolve: (ok: boolean) => void;
    }
  | {
      kind: 'form';
      title: string;
      body?: React.ReactNode;
      fields: FieldSpec[];
      confirmLabel: string;
      resolve: (values: Record<string, string> | null) => void;
    };

export function useDialogs() {
  const [req, setReq] = useState<Request | null>(null);

  const confirm = useCallback(
    (o: { title: string; body?: React.ReactNode; confirmLabel?: string; destructive?: boolean }) =>
      new Promise<boolean>((resolve) => setReq({ kind: 'confirm', confirmLabel: 'Confirm', ...o, resolve })),
    [],
  );

  const form = useCallback(
    (o: { title: string; body?: React.ReactNode; fields: FieldSpec[]; confirmLabel?: string }) =>
      new Promise<Record<string, string> | null>((resolve) => setReq({ kind: 'form', confirmLabel: 'Save', ...o, resolve })),
    [],
  );

  /** A single text field; resolves to the trimmed value, or null when cancelled or empty. */
  const prompt = useCallback(
    async (o: { title: string; label?: string; value?: string; placeholder?: string; confirmLabel?: string }) => {
      const v = await form({
        title: o.title,
        confirmLabel: o.confirmLabel ?? 'Save',
        fields: [{ name: 'value', label: o.label ?? '', value: o.value, placeholder: o.placeholder, required: true }],
      });
      const out = v?.value.trim();
      return out ? out : null;
    },
    [form],
  );

  const close = useCallback(
    (result: boolean | Record<string, string> | null) => {
      setReq((r) => {
        if (r?.kind === 'confirm') r.resolve(result === true);
        else if (r?.kind === 'form') r.resolve(typeof result === 'object' ? result : null);
        return null;
      });
    },
    [],
  );

  const node = <DialogView req={req} onClose={close} />;
  return { confirm, prompt, form, dialog: node };
}

function DialogView({ req, onClose }: { req: Request | null; onClose: (result: boolean | Record<string, string> | null) => void }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {req && (
        <motion.div
          key="dialog"
          className="fixed inset-0 z-[90] flex items-start justify-center bg-shade/[0.14] px-4 pt-[14vh] text-[14px] leading-[1.4] text-ink"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) onClose(req.kind === 'confirm' ? false : null);
          }}
        >
          <motion.div
            role={req.kind === 'confirm' ? 'alertdialog' : 'dialog'}
            aria-modal
            aria-label={req.title}
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.99, transition: { duration: DURATION.fast * 0.7 } }}
            transition={{ duration: DURATION.standard, ease: EASE_OUT }}
            className="max-h-[calc(100dvh-22vh)] w-full max-w-[420px] overflow-y-auto rounded-[12px] border border-black/[0.08] bg-off-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_24px_64px_-20px_rgba(0,0,0,0.3)]"
          >
            {req.kind === 'confirm' ? <ConfirmBody req={req} onClose={onClose} /> : <FormBody req={req} onClose={onClose} />}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

const btnQuiet =
  'h-8 rounded-[6px] px-3 text-muted outline-none transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink focus-visible:bg-black/[0.06] focus-visible:text-ink';
const btnSolid = 'h-8 rounded-[6px] bg-ink px-3 text-off-white transition-colors duration-150 ease-out hover:bg-ink/90 disabled:opacity-40';

/**
 * Esc cancels, before anything underneath (an overlay, the page) hears it. Other keys
 * stay with the dialog too, so the page's shortcuts don't fire behind it; fields keep
 * theirs, and the page ignores keys typed into fields anyway.
 */
function useEscape(onEscape: () => void) {
  const ref = useRef(onEscape);
  ref.current = onEscape;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') {
        const t = e.target as HTMLElement | null;
        if (!t?.closest?.('input, textarea')) e.stopPropagation();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      ref.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}

function ConfirmBody({
  req,
  onClose,
}: {
  req: Extract<Request, { kind: 'confirm' }>;
  onClose: (result: boolean) => void;
}) {
  const okRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEscape(() => onClose(false));
  // Destructive: Enter shouldn't be one keystroke from losing something, so Cancel takes focus.
  useEffect(() => (req.destructive ? cancelRef : okRef).current?.focus(), [req.destructive]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <p className="font-content text-[16px] leading-[1.35]">{req.title}</p>
        {req.body && <div className="text-muted">{req.body}</div>}
      </div>
      <div className="flex justify-end gap-1.5">
        <button ref={cancelRef} type="button" className={btnQuiet} onClick={() => onClose(false)}>
          Cancel
        </button>
        <button
          ref={okRef}
          type="button"
          className={req.destructive ? 'h-8 rounded-[6px] bg-[#B4232C] px-3 text-white transition-colors duration-150 ease-out hover:bg-[#9E1E26]' : btnSolid}
          onClick={() => onClose(true)}
        >
          {req.confirmLabel}
        </button>
      </div>
    </div>
  );
}

function FormBody({
  req,
  onClose,
}: {
  req: Extract<Request, { kind: 'form' }>;
  onClose: (result: Record<string, string> | null) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(req.fields.map((f) => [f.name, f.value ?? f.options?.[0]?.value ?? ''])),
  );
  const firstRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  useEscape(() => onClose(null));
  useEffect(() => {
    const el = firstRef.current;
    if (!el) return;
    el.focus();
    el.select?.();
  }, []);

  const missing = req.fields.some((f) => f.required && !values[f.name]?.trim());
  const submit = () => {
    if (!missing) onClose(values);
  };
  let focused = false;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex flex-col gap-1.5">
        <p className="font-content text-[16px] leading-[1.35]">{req.title}</p>
        {req.body && <div className="text-muted">{req.body}</div>}
      </div>
      <div className="flex flex-col gap-3">
        {req.fields.map((f) => {
          const set = (v: string) => setValues((x) => ({ ...x, [f.name]: v }));
          const takeFocus = !focused && !f.options;
          if (takeFocus) focused = true;
          const input = 'w-full rounded-[6px] border border-black/[0.1] bg-surface/70 px-2.5 text-ink transition-colors duration-150 ease-out placeholder:text-black/30 hover:border-black/[0.16] focus:border-black/[0.24] focus:bg-surface focus:outline-none';
          return (
            <label key={f.name} className="flex flex-col gap-1">
              {f.label && <span className="text-muted">{f.label}</span>}
              {f.options ? (
                <span role="radiogroup" className="inline-grid w-fit grid-flow-col gap-0.5 rounded-[6px] bg-off-white-dark p-0.5">
                  {f.options.map((o) => {
                    const on = values[f.name] === o.value;
                    return (
                      <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => set(o.value)}
                        className={`h-7 rounded-[5px] px-3 transition-colors duration-150 ease-out ${
                          on ? 'bg-surface text-ink shadow-[0_1px_2px_rgba(0,0,0,0.08),0_0_0_1px_rgba(0,0,0,0.04)]' : 'text-muted hover:text-ink'
                        }`}
                      >
                        {o.label}
                      </button>
                    );
                  })}
                </span>
              ) : f.multiline ? (
                <textarea
                  ref={takeFocus ? (el) => { firstRef.current = el; } : undefined}
                  value={values[f.name]}
                  onChange={(e) => set(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      submit();
                    }
                  }}
                  placeholder={f.placeholder}
                  rows={3}
                  className={`${input} resize-none py-1.5 leading-[1.45]`}
                />
              ) : (
                <input
                  ref={takeFocus ? (el) => { firstRef.current = el; } : undefined}
                  value={values[f.name]}
                  onChange={(e) => set(e.target.value)}
                  placeholder={f.placeholder}
                  spellCheck={false}
                  className={`${input} h-8`}
                />
              )}
              {f.hint && <span className="text-black/35">{f.hint}</span>}
            </label>
          );
        })}
      </div>
      <div className="flex justify-end gap-1.5">
        <button type="button" className={btnQuiet} onClick={() => onClose(null)}>
          Cancel
        </button>
        <button type="submit" className={btnSolid} disabled={missing}>
          {req.confirmLabel}
        </button>
      </div>
    </form>
  );
}
