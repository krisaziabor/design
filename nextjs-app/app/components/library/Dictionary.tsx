import React from 'react';
import type { LibraryCollection, LibraryTypeDef } from '@/app/lib/library-types';
import { RESOURCE_GROUPS } from '@/app/lib/library-types';
import { DECIDING_ORDER, DICTIONARY_INTRO, RESOURCE_GROUP_DEFS, RESOURCES_TEST, TIE_BREAKERS } from '@/app/lib/dictionary';

/**
 * The Dictionary: every Type with its unit, who it's for and what you'd reference it for,
 * then the rules for edge cases. Rendered in the peek overlay and on /dictionary.
 * Works as a server or client component (no hooks).
 */
export default function Dictionary({
  types,
  collections,
  onPickType,
  manage,
}: {
  types: LibraryTypeDef[];
  collections?: LibraryCollection[];
  /** In the peek: clicking a Type filters the library to it. */
  onPickType?: (slug: string) => void;
  /** On /dictionary: controls to add, edit and delete Types and Collections. */
  manage?: Manage;
}) {
  const themes = manage
    ? collections ?? []
    : collections?.filter((c) => c.kind === 'theme' && c.count > 0) ?? [];

  return (
    <div className="text-[14px] leading-[1.5] text-ink">
      <p className="max-w-[60ch] text-muted">{DICTIONARY_INTRO}</p>

      {/* Types */}
      <section className="mt-8">
        <SectionLabel action={manage && <AddButton onClick={manage.newType}>New Type</AddButton>}>Types</SectionLabel>
        <div className="border-t border-hairline">
          <div className={`hidden md:grid ${manage ? 'grid-cols-[180px_1fr_1fr_1.4fr_28px]' : 'grid-cols-[180px_1fr_1fr_1.4fr]'} gap-6 py-2 text-muted border-b border-hairline`}>
            <span>Type</span>
            <span>Unit</span>
            <span>Someone…</span>
            <span>You’d reference it for</span>
            {manage && <span />}
          </div>
          {types.map((t) => (
            <article
              key={t.id}
              id={`type-${t.slug}`}
              className={`relative grid gap-x-6 gap-y-2 border-b border-hairline py-4 ${manage ? 'pr-9 md:pr-0 md:grid-cols-[180px_1fr_1fr_1.4fr_28px]' : 'md:grid-cols-[180px_1fr_1fr_1.4fr]'}`}
            >
              <div>
                {onPickType ? (
                  <button
                    type="button"
                    onClick={() => onPickType(t.slug)}
                    className="font-content text-left hover:underline decoration-black/20 underline-offset-4"
                  >
                    {t.name}
                  </button>
                ) : (
                  <a href={`/?type=${t.slug}`} className="font-content hover:underline decoration-black/20 underline-offset-4">
                    {t.name}
                  </a>
                )}
                <span className="ml-2 tabular-nums text-muted">{t.count}</span>
                {t.summary && <p className="mt-1 text-muted md:hidden">{t.summary}</p>}
              </div>
              <Cell label="Unit">{t.unit}</Cell>
              <Cell label="Someone…">{t.verb}</Cell>
              <Cell label="For">
                {t.referenceFor}
                {t.examples.length > 0 && <span className="mt-1.5 block text-muted">{t.examples.join(' · ')}</span>}
              </Cell>
              {manage && (
                <div className="absolute right-0 top-3 md:static md:-mt-1">
                  {manage.rowMenu([
                    { label: 'Edit…', onSelect: () => manage.editType(t) },
                    { label: 'Delete…', onSelect: () => manage.deleteType(t) },
                  ], `${t.name} actions`)}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* Rules */}
      <section className="mt-10 grid gap-10 md:grid-cols-2">
        <div>
          <SectionLabel>Deciding, in order</SectionLabel>
          <ol className="flex flex-col gap-2">
            {DECIDING_ORDER.map((d, i) => (
              <li key={d.question} className="grid grid-cols-[20px_1fr] gap-2">
                <span className="tabular-nums text-muted">{i + 1}</span>
                <span>
                  {d.question} <span className="text-muted">→ {d.type}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <SectionLabel>Tie-breakers</SectionLabel>
          <dl className="flex flex-col gap-3">
            {TIE_BREAKERS.map((t) => (
              <div key={t.case}>
                <dt>{t.case}</dt>
                <dd className="text-muted">{t.rule}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Resources + collections */}
      <section className="mt-10 grid gap-10 md:grid-cols-2">
        <div>
          <SectionLabel>Resources</SectionLabel>
          <p className="mb-3 text-muted">{RESOURCES_TEST}</p>
          <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-1.5">
            {RESOURCE_GROUPS.map((g) => (
              <React.Fragment key={g}>
                <dt>{g}</dt>
                <dd className="text-muted">{RESOURCE_GROUP_DEFS[g]}</dd>
              </React.Fragment>
            ))}
          </dl>
        </div>
        {(themes.length > 0 || manage) && (
          <div>
            <SectionLabel action={manage && <AddButton onClick={manage.newCollection}>New Collection</AddButton>}>Collections</SectionLabel>
            <p className="mb-3 text-muted">
              {manage ? 'Themes that cut across Types, and the projects things were saved for. An item can be in several.' : 'Themes that cut across Types. An item can be in several.'}
            </p>
            {manage ? (
              <ul className="border-t border-hairline">
                {themes.map((c) => (
                  <li key={c.id} className="grid grid-cols-[1fr_28px] items-start gap-3 border-b border-hairline py-2.5">
                    <div className="min-w-0">
                      <a href={`/?collection=${c.slug}`} className="font-content hover:underline decoration-black/20 underline-offset-4">
                        {c.name}
                      </a>
                      <span className="ml-2 tabular-nums text-muted">{c.count}</span>
                      <span className="ml-2 text-black/35">{c.kind === 'project' ? 'Project' : 'Theme'}</span>
                      {c.description && <p className="text-muted">{c.description}</p>}
                    </div>
                    <div className="-mt-0.5">
                      {manage.rowMenu([
                        { label: 'Edit…', onSelect: () => manage.editCollection(c) },
                        { label: 'Delete…', onSelect: () => manage.deleteCollection(c) },
                      ], `${c.name} actions`)}
                    </div>
                  </li>
                ))}
                {themes.length === 0 && <li className="py-2.5 text-muted">None yet.</li>}
              </ul>
            ) : (
              <dl className="grid grid-cols-[160px_1fr] gap-x-3 gap-y-1.5">
                {themes.map((c) => (
                  <React.Fragment key={c.id}>
                    <dt className="font-content">{c.name}</dt>
                    <dd className="text-muted">{c.description}</dd>
                  </React.Fragment>
                ))}
              </dl>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

export type Manage = {
  newType: () => void;
  editType: (t: LibraryTypeDef) => void;
  deleteType: (t: LibraryTypeDef) => void;
  newCollection: () => void;
  editCollection: (c: LibraryCollection) => void;
  deleteCollection: (c: LibraryCollection) => void;
  /** A row's ⋯ menu, rendered by the client wrapper. */
  rowMenu: (items: { label: string; onSelect: () => void }[], label: string) => React.ReactNode;
};

function SectionLabel({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <p className="font-content italic text-muted">{children}</p>
      {action}
    </div>
  );
}

function AddButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-my-1 rounded-box px-1.5 py-0.5 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink"
    >
      + {children}
    </button>
  );
}

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[76px_1fr] gap-3 md:block">
      <span className="text-muted md:hidden">{label}</span>
      <span>{children}</span>
    </div>
  );
}
