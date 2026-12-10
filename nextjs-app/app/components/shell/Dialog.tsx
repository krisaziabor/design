'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

/* ─────────────────────────────────────────────────────────
 * DIALOG
 *
 * The app's own modal, in place of the browser's prompt() and confirm().
 * An ink bar that rises from the bottom over a faint scrim, so the page stays
 * readable above it. Esc or a click away cancels, Enter confirms. `useDialogs()` gives promise-based confirm / prompt / form helpers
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

/** One field with nothing beside it (no hint, not multi-line, not a choice): the bar is a single row. */
function isCompact(req: Request) {
  if (req.kind === 'confirm') return true;
  if (req.body) return false;
  const [only, ...rest] = req.fields;
  return rest.length === 0 && !only.multiline && !only.options && !only.hint;
}

function DialogView({ req, onClose }: { req: Request | null; onClose: (result: boolean | Record<string, string> | null) => void }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {req && (
        <motion.div
          key="dialog"
          className="fixed inset-0 z-[90] flex items-end justify-center bg-shade/[0.06] px-3 pb-[max(12px,env(safe-area-inset-bottom))] text-[14px] leading-[1.4] sm:px-4 sm:pb-4"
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
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10, transition: { duration: DURATION.fast * 0.7 } }}
            transition={{ duration: DURATION.standard, ease: EASE_OUT }}
            className={`max-h-[calc(100dvh-24px)] w-full max-w-[880px] overflow-y-auto rounded-[12px] bg-ink text-off-white shadow-[0_18px_48px_-16px_rgba(0,0,0,0.45)] ${
              isCompact(req) ? 'py-3 pl-5 pr-3' : 'p-5'
            }`}
          >
            {req.kind === 'confirm' ? <ConfirmBody req={req} onClose={onClose} /> : <FormBody req={req} onClose={onClose} />}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

// The bar is ink with page-coloured type, so it inverts with the theme.
const btnQuiet =
  'h-8 shrink-0 rounded-[6px] px-3 text-off-white/65 outline-none transition-colors duration-150 ease-out hover:bg-off-white/10 hover:text-off-white focus-visible:bg-off-white/15 focus-visible:text-off-white';
const btnSolid =
  'h-8 shrink-0 rounded-[6px] bg-off-white px-3 text-ink outline-none transition-colors duration-150 ease-out hover:bg-off-white/90 focus-visible:ring-2 focus-visible:ring-off-white/40 disabled:opacity-40';
const btnDanger =
  'h-8 shrink-0 rounded-[6px] bg-[#B4232C] px-3 text-white outline-none transition-colors duration-150 ease-out hover:bg-[#9E1E26] focus-visible:ring-2 focus-visible:ring-off-white/40';
const titleCls = 'font-content italic text-[17px] leading-[1.3]';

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

function Actions({ onCancel, confirmLabel, destructive, disabled, okRef, cancelRef, submit }: {
  onCancel: () => void;
  confirmLabel: string;
  destructive?: boolean;
  disabled?: boolean;
  okRef?: React.Ref<HTMLButtonElement>;
  cancelRef?: React.Ref<HTMLButtonElement>;
  submit?: boolean;
}) {
  return (
    <div className="ml-auto flex shrink-0 gap-1.5">
      <button ref={cancelRef} type="button" className={btnQuiet} onClick={onCancel}>
        Cancel
      </button>
      <button ref={okRef} type={submit ? 'submit' : 'button'} className={destructive ? btnDanger : btnSolid} disabled={disabled}>
        {confirmLabel}
      </button>
    </div>
  );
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
    <form
      className="flex flex-wrap items-center gap-x-4 gap-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        onClose(true);
      }}
    >
      <div className="min-w-[min(100%,240px)] flex-1">
        <p className={titleCls}>{req.title}</p>
        {req.body && <div className="text-off-white/60">{req.body}</div>}
      </div>
      <Actions onCancel={() => onClose(false)} confirmLabel={req.confirmLabel} destructive={req.destructive} okRef={okRef} cancelRef={cancelRef} submit />
    </form>
  );
}

const inputCls =
  'w-full rounded-[6px] border border-off-white/[0.14] bg-off-white/[0.08] px-2.5 text-off-white transition-colors duration-150 ease-out placeholder:text-off-white/35 hover:border-off-white/25 focus:border-off-white/45 focus:bg-off-white/[0.12] focus:outline-none';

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
  const compact = isCompact(req);
  let focused = false;

  const field = (f: FieldSpec) => {
    const set = (v: string) => setValues((x) => ({ ...x, [f.name]: v }));
    const takeFocus = !focused && !f.options;
    if (takeFocus) focused = true;
    const ref = takeFocus ? (el: HTMLInputElement | HTMLTextAreaElement | null) => { firstRef.current = el; } : undefined;
    if (f.options)
      return (
        <span role="radiogroup" aria-label={f.label} className="inline-grid w-fit grid-flow-col gap-0.5 rounded-[6px] bg-off-white/[0.08] p-0.5">
          {f.options.map((o) => {
            const on = values[f.name] === o.value;
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => set(o.value)}
                className={`h-7 rounded-[5px] px-3 transition-colors duration-150 ease-out ${on ? 'bg-off-white text-ink' : 'text-off-white/65 hover:text-off-white'}`}
              >
                {o.label}
              </button>
            );
          })}
        </span>
      );
    if (f.multiline)
      return (
        <textarea
          ref={ref}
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
          className={`${inputCls} resize-none py-1.5 leading-[1.45]`}
        />
      );
    return (
      <input
        ref={ref}
        value={values[f.name]}
        onChange={(e) => set(e.target.value)}
        placeholder={f.placeholder}
        aria-label={compact ? f.label || req.title : undefined}
        spellCheck={false}
        className={`${inputCls} h-8`}
      />
    );
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submit();
  };
  const actions = <Actions onCancel={() => onClose(null)} confirmLabel={req.confirmLabel} disabled={missing} submit />;

  // One field: title, field and buttons on one line (wrapping on a phone).
  if (compact)
    return (
      <form className="flex flex-wrap items-center gap-x-4 gap-y-2" onSubmit={onSubmit}>
        <p className={`${titleCls} shrink-0`}>{req.title}</p>
        <div className="min-w-[min(100%,240px)] flex-1">{field(req.fields[0])}</div>
        {actions}
      </form>
    );

  // Several: title and buttons along the top, fields side by side beneath (long ones take the row).
  return (
    <form className="flex flex-col gap-4" onSubmit={onSubmit}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-[min(100%,240px)] flex-1 pt-1">
          <p className={titleCls}>{req.title}</p>
          {req.body && <div className="text-off-white/60">{req.body}</div>}
        </div>
        {actions}
      </div>
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        {req.fields.map((f) => (
          <label key={f.name} className={`flex flex-col gap-1 ${f.multiline || f.options ? 'sm:col-span-2' : ''}`}>
            {f.label && <span className="text-off-white/60">{f.label}</span>}
            {field(f)}
            {f.hint && <span className="text-off-white/45">{f.hint}</span>}
          </label>
        ))}
      </div>
    </form>
  );
}
