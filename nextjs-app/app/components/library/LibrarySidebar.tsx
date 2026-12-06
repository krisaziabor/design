'use client';

import React from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import type { LibraryData } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

/**
 * Off-canvas sidebar, closed by default. Toggle with the top-left icon or `[`.
 * Holds navigation that doesn't fit the central filters (projects now;
 * collections and saved searches in later steps).
 */
export default function LibrarySidebar({
  open,
  onClose,
  data,
  filters,
  onSelectCategory,
  onSelectProject,
}: {
  open: boolean;
  onClose: () => void;
  data: LibraryData;
  filters: { category: string | null; project: string | null };
  onSelectCategory: (id: string | null) => void;
  onSelectProject: (id: string | null) => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="scrim"
            className="fixed inset-0 z-40 bg-black/[0.06]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            onClick={onClose}
          />
          <motion.aside
            key="sidebar"
            className="fixed left-0 top-0 bottom-0 z-50 w-[280px] max-w-[85vw] flex flex-col bg-off-white border-r border-hairline shadow-[0_0_40px_-12px_rgba(0,0,0,0.15)]"
            initial={{ x: -24, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -24, opacity: 0 }}
            transition={{ duration: DURATION.standard, ease: EASE_OUT }}
            aria-label="Library navigation"
          >
            <div className="flex items-center justify-between px-5 h-14 shrink-0">
              <span className="text-[15px] text-ink">Library</span>
              <button
                type="button"
                onClick={onClose}
                className="text-[13px] text-muted hover:text-ink transition-colors duration-150 ease-out"
                title="Close  ["
              >
                Close
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 pb-6 text-[15px]">
              <Section title="Categories">
                <Item label="All" count={data.items.length} active={!filters.category && !filters.project} onClick={() => onSelectCategory(null)} />
                {data.categories
                  .filter((c) => c.count > 0)
                  .map((c) => (
                    <Item
                      key={c.id}
                      label={c.name}
                      count={c.count}
                      hint={c.description ?? undefined}
                      active={filters.category === c.id}
                      onClick={() => onSelectCategory(c.id)}
                    />
                  ))}
              </Section>

              {data.projects.some((p) => p.count > 0) && (
                <Section title="Projects">
                  {data.projects
                    .filter((p) => p.count > 0)
                    .map((p) => (
                      <Item key={p.id} label={p.name} count={p.count} active={filters.project === p.id} onClick={() => onSelectProject(p.id)} />
                    ))}
                </Section>
              )}
            </nav>

            <div className="flex items-center justify-between px-5 py-4 border-t border-hairline text-[13px] text-muted shrink-0">
              <Link href="/info" className="hover:text-ink transition-colors duration-150 ease-out">
                Info
              </Link>
              <form method="post" action="/api/auth/logout">
                <button type="submit" className="hover:text-ink transition-colors duration-150 ease-out">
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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-4 first:mt-1">
      <p className="px-2 mb-1 text-[12px] text-muted italic">{title}</p>
      <ul className="flex flex-col">{children}</ul>
    </div>
  );
}

function Item({
  label,
  count,
  hint,
  active,
  onClick,
}: {
  label: string;
  count: number;
  hint?: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        title={hint}
        className={`w-full flex items-baseline gap-2 rounded-md px-2 py-1 text-left transition-colors duration-150 ease-out ${
          active ? 'bg-off-white-dark text-ink' : 'text-muted hover:text-ink'
        }`}
      >
        <span className="truncate">{label}</span>
        <span className="ml-auto text-[12px] text-muted tabular-nums">{count}</span>
      </button>
    </li>
  );
}
