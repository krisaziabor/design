'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { toggleTheme, useTheme } from '@/app/lib/theme';
import { Signature } from './Signature';
import { ResearchDot } from '@/app/components/research/ResearchDock';
import { useAccessCount, useReviewCount } from '@/app/components/review/store';

const PAGES = [
  { href: '/', label: 'Library' },
  { href: '/resources', label: 'Resources' },
  { href: '/research', label: 'Research' },
  { href: '/dictionary', label: 'Dictionary' },
  { href: '/review', label: 'Review' },
  { href: '/ideas', label: 'Ideas' },
  { href: '/signin/arrange', label: 'Sign-in page' },
  { href: '/changelog', label: 'Changelog' },
  { href: '/colophon', label: 'Colophon' },
];

/**
 * The one sidebar every page shares: off-canvas, closed by default, toggled with the
 * top-left icon or `[`. Pages first, then whatever the current page adds (Types and
 * Collections on the Library, groups on Resources…), then the credit and sign out.
 */
export default function AppSidebar({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  const pathname = usePathname();
  const theme = useTheme();
  const toReview = useReviewCount() + useAccessCount();
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="scrim"
            className="fixed inset-0 z-40 bg-shade/[0.06]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            onClick={onClose}
          />
          <motion.aside
            key="sidebar"
            className="fixed left-0 top-0 bottom-0 z-50 flex w-[280px] max-w-[85vw] flex-col border-r border-hairline bg-off-white text-[14px] leading-[1.4] shadow-[0_0_40px_-12px_rgba(0,0,0,0.15)]"
            initial={{ x: -24, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -24, opacity: 0 }}
            transition={{ duration: DURATION.standard, ease: EASE_OUT }}
            aria-label="Navigation"
          >
            <div className="flex h-14 shrink-0 items-center justify-between px-5">
              <span className="font-content italic text-ink">Design Library</span>
              <button type="button" onClick={onClose} className="text-muted transition-colors duration-150 ease-out hover:text-ink" title="Close  [">
                Close
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 pb-6">
              <SidebarSection title="Pages">
                {PAGES.map((p) => {
                  const active = p.href === '/' ? pathname === '/' : pathname.startsWith(p.href);
                  return (
                    <SidebarItem
                      key={p.href}
                      label={p.label}
                      href={p.href}
                      active={active}
                      count={p.href === '/review' && toReview ? toReview : undefined}
                      waiting={p.href === '/review'}
                      onClick={onClose}
                      aside={p.href === '/research' ? <ResearchDot onNavigate={onClose} /> : undefined}
                    />
                  );
                })}
              </SidebarSection>
              {children}
            </nav>

            <div className="flex shrink-0 items-center justify-between border-t border-hairline px-5 py-4 text-muted">
              {/* Signs itself as the sidebar opens, and again when pointed at. */}
              <Signature write weight={5} className="w-[52px]" />
              <span className="flex-1" />
              <button
                type="button"
                onClick={toggleTheme}
                className="mr-4 transition-colors duration-150 ease-out hover:text-ink"
                title="Switch theme  ⇧D"
              >
                {theme === 'dark' ? 'Light' : 'Dark'}
              </button>
              <form method="post" action="/api/auth/logout">
                <button type="submit" className="transition-colors duration-150 ease-out hover:text-ink">
                  Sign out
                </button>
              </form>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

export function SidebarSection({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mt-4 first:mt-1">
      <div className="mb-1 flex items-baseline justify-between px-2">
        <p className="font-content italic text-muted">{title}</p>
        {action}
      </div>
      <ul className="flex flex-col">{children}</ul>
    </div>
  );
}

export function SidebarItem({
  label,
  count,
  waiting,
  shared,
  active,
  onClick,
  href,
  hover,
  aside,
}: {
  label: string;
  count?: number;
  /** The count is of things waiting for you: a dot leads it. */
  waiting?: boolean;
  /** Someone outside can see it: a green dot follows its name. */
  shared?: boolean;
  active: boolean;
  onClick?: () => void;
  href?: string;
  hover?: React.HTMLAttributes<HTMLElement>;
  /** Sits at the row's right edge, outside the link (a status dot with its own hover card). */
  aside?: React.ReactNode;
}) {
  const cls = `flex w-full items-baseline gap-2 rounded-box px-2 py-1 touch:py-1.5 text-left transition-colors duration-150 ease-out ${
    active ? 'bg-black/[0.05] text-ink' : 'text-muted hover:text-ink'
  }${aside ? ' pr-7' : ''}`;
  const inner = (
    <>
      <span className="truncate">{label}</span>
      {shared && <span role="img" aria-label="Shared" title="Shared: anyone with the link can see it" className="h-[7px] w-[7px] shrink-0 self-center rounded-full bg-green-500" />}
      {count !== undefined && (
        <span className={`ml-auto flex items-center gap-1.5 tabular-nums ${waiting ? 'text-ink' : 'text-black/30'}`}>
          {waiting && <span aria-hidden className="h-[7px] w-[7px] shrink-0 rounded-full bg-yellow-400" />}
          {count}
        </span>
      )}
    </>
  );
  return (
    <li className={aside ? 'group relative' : undefined}>
      {href ? (
        <Link href={href} onClick={onClick} className={cls} aria-current={active ? 'page' : undefined} {...hover}>
          {inner}
        </Link>
      ) : (
        <button type="button" onClick={onClick} className={cls} {...hover}>
          {inner}
        </button>
      )}
      {aside && <span className="absolute right-1 top-1/2 -translate-y-1/2">{aside}</span>}
    </li>
  );
}

export function SidebarIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
      <rect x="2.5" y="3.5" width="13" height="11" rx="2" stroke="currentColor" />
      <path d="M6.5 3.5v11" stroke="currentColor" />
    </svg>
  );
}

export function SidebarButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-ml-1.5 rounded-md p-1.5 text-muted transition-colors duration-150 ease-out hover:bg-off-white-dark hover:text-ink"
      aria-label="Open sidebar"
      title="Sidebar  ["
    >
      <SidebarIcon />
    </button>
  );
}
