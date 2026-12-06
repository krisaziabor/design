'use client';

import React from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import type { LibraryData } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import type { HoverTarget, useDefinitionHover } from './DefinitionCard';

/**
 * Off-canvas sidebar, closed by default. Toggle with the top-left icon or `[`.
 * Types (hover for the definition), Collections (themes, then projects), and links out.
 */
export default function LibrarySidebar({
  open,
  onClose,
  data,
  filters,
  bindDefinition,
  onSelectType,
  onSelectCollection,
  onOpenDictionary,
}: {
  open: boolean;
  onClose: () => void;
  data: LibraryData;
  filters: { type: string | null; collection: string | null };
  bindDefinition: ReturnType<typeof useDefinitionHover>['bind'];
  onSelectType: (slug: string | null) => void;
  onSelectCollection: (slug: string | null) => void;
  onOpenDictionary: () => void;
}) {
  const themes = data.collections.filter((c) => c.kind === 'theme' && c.count > 0);
  const projects = data.collections.filter((c) => c.kind === 'project' && c.count > 0);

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
            className="fixed left-0 top-0 bottom-0 z-50 text-[14px] leading-[1.4] w-[280px] max-w-[85vw] flex flex-col bg-off-white border-r border-hairline shadow-[0_0_40px_-12px_rgba(0,0,0,0.15)]"
            initial={{ x: -24, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -24, opacity: 0 }}
            transition={{ duration: DURATION.standard, ease: EASE_OUT }}
            aria-label="Library navigation"
          >
            <div className="flex items-center justify-between px-5 h-14 shrink-0">
              <span className="text-ink">Library</span>
              <button type="button" onClick={onClose} className="text-muted hover:text-ink transition-colors duration-150 ease-out" title="Close  [">
                Close
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 pb-6">
              <Section
                title="Types"
                action={
                  <button type="button" onClick={onOpenDictionary} className="text-muted hover:text-ink transition-colors duration-150 ease-out" title="Dictionary">
                    ?
                  </button>
                }
              >
                <Item label="All" count={data.items.length} active={!filters.type} onClick={() => onSelectType(null)} />
                {data.types
                  .filter((t) => t.count > 0)
                  .map((t) => (
                    <Item
                      key={t.id}
                      label={t.name}
                      count={t.count}
                      active={filters.type === t.slug}
                      onClick={() => onSelectType(t.slug)}
                      hover={bindDefinition({ kind: 'type', type: t }, 'right')}
                    />
                  ))}
              </Section>

              {themes.length > 0 && (
                <Section title="Collections">
                  {themes.map((c) => (
                    <Item
                      key={c.id}
                      label={c.name}
                      count={c.count}
                      active={filters.collection === c.slug}
                      onClick={() => onSelectCollection(filters.collection === c.slug ? null : c.slug)}
                      hover={bindDefinition(note(c.name, c.description), 'right')}
                    />
                  ))}
                </Section>
              )}

              {projects.length > 0 && (
                <Section title="Projects">
                  {projects.map((c) => (
                    <Item
                      key={c.id}
                      label={c.name.replace(' (project)', '')}
                      count={c.count}
                      active={filters.collection === c.slug}
                      onClick={() => onSelectCollection(filters.collection === c.slug ? null : c.slug)}
                      hover={bindDefinition(note(c.name, c.description), 'right')}
                    />
                  ))}
                </Section>
              )}

              <Section title="Elsewhere">
                <li>
                  <Link href="/resources" className="block rounded-box px-2 py-1 text-muted hover:text-ink transition-colors duration-150 ease-out">
                    Resources
                  </Link>
                </li>
                <li>
                  <Link href="/mobbin" className="block rounded-box px-2 py-1 text-muted hover:text-ink transition-colors duration-150 ease-out">
                    Mobbin
                  </Link>
                </li>
                <li>
                  <Link href="/dictionary" className="block rounded-box px-2 py-1 text-muted hover:text-ink transition-colors duration-150 ease-out">
                    Dictionary
                  </Link>
                </li>
              </Section>
            </nav>

            <div className="flex items-center justify-between px-5 py-4 border-t border-hairline text-muted shrink-0">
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

function note(title: string, body: string | null): HoverTarget {
  return { kind: 'note', title, body };
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mt-4 first:mt-1">
      <div className="px-2 mb-1 flex items-baseline justify-between">
        <p className="font-content text-muted italic">{title}</p>
        {action}
      </div>
      <ul className="flex flex-col">{children}</ul>
    </div>
  );
}

function Item({
  label,
  count,
  active,
  onClick,
  hover,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
  hover?: React.HTMLAttributes<HTMLElement>;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        {...hover}
        className={`w-full flex items-baseline gap-2 rounded-box px-2 py-1 text-left transition-colors duration-150 ease-out ${
          active ? 'bg-black/[0.05] text-ink' : 'text-muted hover:text-ink'
        }`}
      >
        <span className="truncate">{label}</span>
        <span className="ml-auto text-black/30 tabular-nums">{count}</span>
      </button>
    </li>
  );
}
