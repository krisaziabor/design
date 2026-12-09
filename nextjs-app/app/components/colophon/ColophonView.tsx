'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import AppShell from '@/app/components/shell/AppShell';
import { toast } from '@/app/components/shell/toast';
import { DESIGN_SYSTEM, designSystemMarkdown, type Section, type Token } from '@/app/lib/design-system';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

export type ColophonTab = 'colophon' | 'system';

const TABS: { id: ColophonTab; label: string }[] = [
  { id: 'colophon', label: 'Colophon' },
  { id: 'system', label: 'Design system' },
];

const quiet = 'h-7 rounded-box px-2 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink';
const ext = 'underline decoration-black/20 underline-offset-[3px] transition-colors duration-150 ease-out hover:decoration-ink';

/** /colophon: how the library was made, and the design system it follows (copyable as Markdown). */
export default function ColophonView({ initialTab }: { initialTab: ColophonTab }) {
  const [tab, setTab] = useState<ColophonTab>(initialTab);

  const pick = (t: ColophonTab) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === 'system') url.searchParams.set('tab', 'design-system');
    else url.searchParams.delete('tab');
    window.history.replaceState(null, '', url);
  };

  async function copy() {
    try {
      await navigator.clipboard.writeText(designSystemMarkdown());
      toast.success('Design system copied as Markdown');
    } catch {
      toast.error('Couldn’t copy');
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([designSystemMarkdown()], { type: 'text/markdown;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'design-system.md' });
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <AppShell
      title="Colophon"
      actions={
        tab === 'system' && (
          <span className="-mr-2 flex items-center">
            <button type="button" onClick={copy} className={quiet} title="Copy the design system as Markdown">
              Copy
            </button>
            <button type="button" onClick={download} className={quiet} title="Download design-system.md">
              Download .md
            </button>
          </span>
        )
      }
    >
      <div className="mx-auto max-w-[880px] px-4 pb-24 pt-2 md:px-6">
        <div className="flex gap-1.5" role="tablist" aria-label="Colophon sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => pick(t.id)}
              className={`relative h-7 rounded-box border px-2.5 transition-colors duration-150 ease-out ${
                tab === t.id ? 'border-transparent text-ink' : 'border-black/[0.08] bg-black/[0.012] text-muted hover:border-black/[0.16] hover:text-ink'
              }`}
            >
              {tab === t.id && (
                <motion.span
                  layoutId="colophon-tab"
                  className="absolute -inset-px rounded-box border border-ink/50 bg-black/[0.025]"
                  transition={{ duration: DURATION.standard, ease: EASE_OUT }}
                />
              )}
              <span className="relative">{t.label}</span>
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 6, filter: 'blur(2px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -4, filter: 'blur(2px)' }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            role="tabpanel"
          >
            {tab === 'colophon' ? <Colophon onSystem={() => pick('system')} /> : <System />}
          </motion.div>
        </AnimatePresence>
      </div>
    </AppShell>
  );
}

/* ---------------------------------------------------------------- Colophon */

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-8 gap-y-1 border-b border-hairline py-5 md:grid-cols-[160px_1fr]">
      <dt className="font-content italic text-muted">{label}</dt>
      <dd className="flex flex-col gap-1.5 text-ink/90">{children}</dd>
    </div>
  );
}

const A = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={ext}>
    {children}
  </a>
);

function Colophon({ onSystem }: { onSystem: () => void }) {
  return (
    <div className="max-w-[720px] pt-6">
      <p className="font-content text-[16px] leading-[1.6]">
        A private library of design references, kept for everyday use at work: saved quickly, filed by Claude, found again by
        type, collection, color or a note.
      </p>
      <dl className="mt-6 border-t border-hairline">
        <Row label="Type">
          <p>
            <span className="font-[family-name:var(--font-sans-face)]">Die Grotesk</span> for the interface.
          </p>
          <p>
            <span className="font-[family-name:var(--font-lector)]">Lector FSL</span> for what you saved, notes and anything Claude
            wrote, the same serif as <A href="https://krisaziabor.com">krisaziabor.com</A>.
          </p>
        </Row>
        <Row label="Built with">
          <p>
            <A href="https://nextjs.org">Next.js</A>, <A href="https://tailwindcss.com">Tailwind CSS</A> and{' '}
            <A href="https://motion.dev">Motion</A>, hosted on <A href="https://vercel.com">Vercel</A>.
          </p>
          <p>
            Content lives in <A href="https://www.sanity.io">Sanity</A>, edited here or in its Studio.
          </p>
        </Row>
        <Row label="Claude">
          <p>Claude files what you add (a title, a Type, Collections) and plans Research briefs.</p>
          <p>
            Research searches <A href="https://www.are.na">Are.na</A> and <A href="https://mobbin.com">Mobbin</A>. Much of the site
            was built with Claude Code, from ideas left with <kbd className="font-sans">i</kbd>.
          </p>
        </Row>
        <Row label="Inspiration">
          <p>
            <A href="https://recent.design">recent.design</A> for the grid, <A href="https://archive.saman.design">Saman Archive</A>{' '}
            and the <A href="https://www.chris-wang.com/collection">Chris Wang Collection</A> for the idea of a personal archive,
            and Superhuman for working from the keyboard.
          </p>
        </Row>
        <Row label="Rules">
          <p>
            Everything above follows one{' '}
            <button type="button" onClick={onSystem} className={ext}>
              design system
            </button>
            , which you can copy as Markdown for other projects. What changed and when is in the{' '}
            <Link href="/changelog" className={ext}>
              changelog
            </Link>
            .
          </p>
        </Row>
        <Row label="Source">
          <p>
            <A href="https://github.com/krisaziabor/design">github.com/krisaziabor/design</A>
          </p>
        </Row>
      </dl>
    </div>
  );
}

/* ---------------------------------------------------------------- Design system */

function System() {
  return (
    <div className="grid gap-10 pt-6 md:grid-cols-[160px_1fr]">
      <nav className="hidden md:block" aria-label="Design system sections">
        <ol className="sticky top-20 flex flex-col gap-1">
          {DESIGN_SYSTEM.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="text-muted transition-colors duration-150 ease-out hover:text-ink">
                {s.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <div className="flex min-w-0 flex-col">
        {DESIGN_SYSTEM.map((s) => (
          <SectionView key={s.id} s={s} />
        ))}
      </div>
    </div>
  );
}

function SectionView({ s }: { s: Section }) {
  return (
    <section id={s.id} className="scroll-mt-20 border-b border-hairline py-8 first:pt-0 last:border-0">
      <h2 className="font-content text-[16px] italic text-muted">{s.title}</h2>
      {s.intro && <p className="mt-2 max-w-[620px] font-content text-[16px] leading-[1.55]">{s.intro}</p>}
      {s.tokens && <TokenTable section={s} />}
      <ul className="mt-5 flex max-w-[680px] flex-col gap-3">
        {s.rules.map((r) => (
          <li key={r.rule} className="grid grid-cols-[14px_1fr] gap-1">
            <span className="text-black/25" aria-hidden>
              –
            </span>
            <p>
              <span className="text-ink">{r.rule}</span>
              {r.detail && <span className="text-ink/65"> {r.detail}</span>}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TokenTable({ section }: { section: Section }) {
  const t = section.tokens!;
  return (
    <div className="mt-5 overflow-x-auto">
      <table className="w-full min-w-[520px] border-collapse text-left">
        <caption className="sr-only">{t.caption}</caption>
        <thead>
          <tr className="text-muted">
            {t.columns.map((c) => (
              <th key={c} scope="col" className="border-b border-hairline pb-2 pr-4 font-normal">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {t.rows.map((row) => (
            <tr key={row.name} className="group/row align-top">
              <td className="whitespace-nowrap border-b border-hairline py-2.5 pr-4">
                <TokenName section={section.id} row={row} />
              </td>
              <td className="whitespace-nowrap border-b border-hairline py-2.5 pr-4 tabular-nums text-ink/80">
                <TokenValue section={section.id} row={row} />
              </td>
              <td className="border-b border-hairline py-2.5 text-ink/65">{row.use}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const sw = 'inline-block h-4 w-4 rounded-[3px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.1)]';

function TokenName({ section, row }: { section: string; row: Token }) {
  if (section === 'keyboard')
    return (
      <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-[5px] border border-black/[0.1] bg-surface px-1.5 font-sans text-[12px] text-ink shadow-[0_1px_0_rgba(0,0,0,0.06)]">
        {row.name}
      </kbd>
    );
  if (section === 'type')
    return (
      <span className="flex items-baseline gap-3">
        <span className="font-content" style={{ fontSize: row.name, lineHeight: 1 }}>
          Aa
        </span>
        <span className="tabular-nums text-muted">{row.name}</span>
      </span>
    );
  return (
    <span className="flex items-center gap-2.5">
      {row.dark && (
        <span className="flex" aria-hidden>
          <span className={sw} style={{ background: row.light }} />
          <span className={`${sw} -ml-1`} style={{ background: row.dark }} />
        </span>
      )}
      <code className="text-ink">{row.name}</code>
    </span>
  );
}

/** Motion rows play their curve or duration when you point at them. */
function TokenValue({ section, row }: { section: string; row: Token }) {
  const value = row.dark ? `${row.light} / ${row.dark}` : row.light;
  if (section !== 'motion') return <>{value}</>;
  const isCurve = row.light.startsWith('cubic');
  const timing = isCurve ? row.light : 'cubic-bezier(0.215, 0.61, 0.355, 1)';
  const duration = isCurve ? '600ms' : row.light;
  return (
    <span className="flex items-center gap-3">
      <span className="relative h-1.5 w-12 shrink-0 rounded-full bg-black/[0.06]" aria-hidden>
        <span
          className="absolute left-0 top-0 h-1.5 w-1.5 rounded-full bg-ink transition-transform group-hover/row:translate-x-[42px]"
          style={{ transitionTimingFunction: timing, transitionDuration: duration }}
        />
      </span>
      <span className="truncate">{value}</span>
    </span>
  );
}
