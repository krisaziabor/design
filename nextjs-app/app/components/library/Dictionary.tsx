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
}: {
  types: LibraryTypeDef[];
  collections?: LibraryCollection[];
  /** In the peek: clicking a Type filters the library to it. */
  onPickType?: (slug: string) => void;
}) {
  const themes = collections?.filter((c) => c.kind === 'theme' && c.count > 0) ?? [];

  return (
    <div className="text-[14px] leading-[1.5] text-ink">
      <p className="max-w-[60ch] text-muted">{DICTIONARY_INTRO}</p>

      {/* Types */}
      <section className="mt-8">
        <SectionLabel>Types</SectionLabel>
        <div className="border-t border-hairline">
          <div className="hidden md:grid grid-cols-[180px_1fr_1fr_1.4fr] gap-6 py-2 text-muted border-b border-hairline">
            <span>Type</span>
            <span>Unit</span>
            <span>Someone…</span>
            <span>You’d reference it for</span>
          </div>
          {types.map((t) => (
            <article
              key={t.id}
              id={`type-${t.slug}`}
              className="grid gap-x-6 gap-y-2 border-b border-hairline py-4 md:grid-cols-[180px_1fr_1fr_1.4fr]"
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
        {themes.length > 0 && (
          <div>
            <SectionLabel>Collections</SectionLabel>
            <p className="mb-3 text-muted">Themes that cut across Types. An item can be in several.</p>
            <dl className="grid grid-cols-[160px_1fr] gap-x-3 gap-y-1.5">
              {themes.map((c) => (
                <React.Fragment key={c.id}>
                  <dt className="font-content">{c.name}</dt>
                  <dd className="text-muted">{c.description}</dd>
                </React.Fragment>
              ))}
            </dl>
          </div>
        )}
      </section>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="mb-3 font-content italic text-muted">{children}</p>;
}

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[76px_1fr] gap-3 md:block">
      <span className="text-muted md:hidden">{label}</span>
      <span>{children}</span>
    </div>
  );
}
