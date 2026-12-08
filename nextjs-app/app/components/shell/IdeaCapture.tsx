'use client';

import React, { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { useDialogs } from './Dialog';

export const OPEN_IDEA_EVENT = 'library:open-idea';
/** Fired after an idea is saved, so /ideas can refresh. */
export const IDEA_SAVED_EVENT = 'library:idea-saved';

/** Open the idea dialog from anywhere (a sidebar button, a menu). */
export function openIdeaCapture() {
  window.dispatchEvent(new Event(OPEN_IDEA_EVENT));
}

function isTyping(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return Boolean(t?.closest?.('input, textarea, select, [contenteditable="true"]'));
}

/**
 * Leave a note for later, from any page: `i` (or the sidebar's Idea button) opens a small
 * form; it's saved with the page it came from and listed on /ideas, to pick up on
 * another computer.
 */
export default function IdeaCapture() {
  const pathname = usePathname();
  const params = useSearchParams();
  const { form, dialog } = useDialogs();
  const open = useRef(false);

  const capture = useRef<() => void>(() => {});
  capture.current = async () => {
    if (open.current) return;
    open.current = true;
    const qs = params.toString();
    const page = `${pathname}${qs ? `?${qs}` : ''}`;
    const v = await form({
      title: 'Leave an idea',
      body: 'For later. It’s saved with this page and listed under Ideas.',
      confirmLabel: 'Save idea',
      fields: [
        { name: 'text', label: '', multiline: true, placeholder: 'What should change, and why?', required: true, hint: '⌘↵ to save' },
        {
          name: 'kind',
          label: '',
          value: 'feature',
          options: [
            { value: 'feature', label: 'Feature' },
            { value: 'fix', label: 'Fix' },
            { value: 'polish', label: 'Polish' },
          ],
        },
      ],
    });
    open.current = false;
    if (!v) return;
    const res = await fetch('/api/ideas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: v.text, kind: v.kind, page }),
    });
    if (res.ok) {
      toast('Idea saved');
      window.dispatchEvent(new Event(IDEA_SAVED_EVENT));
    }
    else toast.error((await res.json().catch(() => ({}))).error ?? 'Couldn’t save the idea');
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'i' || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      e.preventDefault();
      capture.current();
    };
    const onOpen = () => capture.current();
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_IDEA_EVENT, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_IDEA_EVENT, onOpen);
    };
  }, []);

  if (pathname.startsWith('/signin')) return null;
  return dialog;
}
