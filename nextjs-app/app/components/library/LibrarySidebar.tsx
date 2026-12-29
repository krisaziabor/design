'use client';

import React from 'react';
import Link from 'next/link';
import type { LibraryData } from '@/app/lib/library-types';
import type { SavedSearch } from '@/app/lib/saved-searches';
import Menu from '@/app/components/shell/Menu';
import AppSidebar, { SidebarItem as Item, SidebarSection as Section } from '@/app/components/shell/AppSidebar';
import type { HoverTarget, useDefinitionHover } from './DefinitionCard';

/**
 * The shared sidebar, plus the Library's own sections: Types (hover for the
 * definition), Collections (themes), and Projects.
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
  savedSearches,
  activeSavedKey,
  onOpenSaved,
  onRenameSaved,
  onRemoveSaved,
}: {
  open: boolean;
  onClose: () => void;
  data: LibraryData;
  filters: { type: string | null; collection: string | null };
  bindDefinition: ReturnType<typeof useDefinitionHover>['bind'];
  onSelectType: (slug: string | null) => void;
  onSelectCollection: (slug: string | null) => void;
  onOpenDictionary: () => void;
  savedSearches: SavedSearch[];
  activeSavedKey: string | null;
  onOpenSaved: (s: SavedSearch) => void;
  onRenameSaved: (s: SavedSearch) => void;
  onRemoveSaved: (s: SavedSearch) => void;
}) {
  const themes = data.collections.filter((c) => c.kind === 'theme' && c.count > 0);
  const projects = data.collections.filter((c) => c.kind === 'project' && c.count > 0);

  const manageLink = (
    <Link href="/dictionary" className="text-muted transition-colors duration-150 ease-out hover:text-ink" title="Add, edit or delete Types and Collections">
      Edit
    </Link>
  );

  return (
    <AppSidebar open={open} onClose={onClose}>
      {savedSearches.length > 0 && (
        <Section title="Saved searches">
          {savedSearches.map((s) => (
            <Item
              key={s.key}
              label={s.name}
              active={activeSavedKey === s.key}
              onClick={() => onOpenSaved(s)}
              aside={
                <span className="block transition-opacity duration-150 ease-out can-hover:opacity-0 can-hover:group-hover:opacity-100 focus-within:opacity-100">
                  <Menu
                    label={`Saved search “${s.name}”`}
                    items={[
                      { label: 'Rename…', onSelect: () => onRenameSaved(s) },
                      { label: 'Remove', onSelect: () => onRemoveSaved(s) },
                    ]}
                    triggerClassName="flex h-5 w-5 items-center justify-center rounded-box text-muted transition-colors duration-150 ease-out hover:text-ink"
                    trigger={
                      <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
                        <circle cx="3" cy="7" r="1.1" />
                        <circle cx="7" cy="7" r="1.1" />
                        <circle cx="11" cy="7" r="1.1" />
                      </svg>
                    }
                  />
                </span>
              }
            />
          ))}
        </Section>
      )}

      <Section
        title="Types"
        action={
          <button type="button" onClick={onOpenDictionary} className="text-muted transition-colors duration-150 ease-out hover:text-ink" title="Dictionary">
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
        <Section title="Collections" action={manageLink}>
          {themes.map((c) => (
            <Item
              key={c.id}
              label={c.name}
              count={c.count}
              shared={c.shared}
              active={filters.collection === c.slug}
              onClick={() => onSelectCollection(filters.collection === c.slug ? null : c.slug)}
              hover={bindDefinition(note(c.name, c.description), 'right')}
            />
          ))}
        </Section>
      )}

      {projects.length > 0 && (
        <Section title="Projects" action={manageLink}>
          {projects.map((c) => (
            <Item
              key={c.id}
              label={c.name.replace(' (project)', '')}
              count={c.count}
              shared={c.shared}
              active={filters.collection === c.slug}
              onClick={() => onSelectCollection(filters.collection === c.slug ? null : c.slug)}
              hover={bindDefinition(note(c.name, c.description), 'right')}
            />
          ))}
        </Section>
      )}
    </AppSidebar>
  );
}

function note(title: string, body: string | null): HoverTarget {
  return { kind: 'note', title, body };
}
