'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import AppSidebar, { SidebarButton } from './AppSidebar';

function isTyping(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return Boolean(t?.closest?.('input, textarea, select, [contenteditable="true"]'));
}

const ShellContext = createContext<{ openSidebar: () => void }>({ openSidebar: () => {} });
/** Lets a page's own panel host the sidebar button. */
export const useShell = () => useContext(ShellContext);

/**
 * Page frame shared by everything except the Library home (which has its own richer
 * top bar): the sidebar, a top bar with the sidebar toggle, the page title and actions.
 * `fill` makes the content a fixed-height area for pages that manage their own scroll.
 */
export default function AppShell({
  title,
  actions,
  sidebar,
  fill,
  panel,
  children,
}: {
  title: React.ReactNode;
  actions?: React.ReactNode;
  sidebar?: React.ReactNode;
  fill?: boolean;
  /**
   * A full-height column left of the page (with `fill`), like a chat app's list. It carries
   * the sidebar button and title from md up, so its dividing line runs the full height.
   */
  panel?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape' && open) return setOpen(false);
      if (e.key === '[' && !isTyping(e.target)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <ShellContext.Provider value={{ openSidebar: () => setOpen(true) }}>
    <MotionConfig reducedMotion="user">
      <div className={`flex ${fill ? 'h-dvh overflow-hidden' : 'min-h-dvh'} bg-off-white text-[14px] leading-[1.4] text-ink`}>
        <AppSidebar open={open} onClose={() => setOpen(false)}>
          {/* Picking anything the page adds (a group, a filter) closes the sidebar, like the pages above it. */}
          <div
            className="[&>*:first-child]:mt-4"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('li > a, li > button')) setOpen(false);
            }}
          >
            {sidebar}
          </div>
        </AppSidebar>
        {panel}
        <div className={`flex min-w-0 flex-1 flex-col ${fill ? 'h-full' : ''}`}>
          <header className={`${fill ? '' : 'sticky top-0'} z-20 flex h-14 shrink-0 items-center gap-3 bg-off-white/90 px-4 backdrop-blur-md md:px-6`}>
            <span className={panel ? 'flex md:hidden' : 'flex'}>
              <SidebarButton onClick={() => setOpen(true)} />
            </span>
            <div className="min-w-0 flex-1 truncate">{title}</div>
            {actions}
          </header>
          <div className={fill ? 'min-h-0 flex-1' : ''}>{children}</div>
        </div>
      </div>
    </MotionConfig>
    </ShellContext.Provider>
  );
}
