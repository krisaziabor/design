'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import AppShell from '@/app/components/shell/AppShell';
import PillOutline from '@/app/components/shell/PillOutline';
import { toast } from '@/app/components/shell/toast';
import Menu from '@/app/components/shell/Menu';
import {
  DESIGN_SYSTEM,
  FONTS,
  conversionPromptMarkdown,
  designSystemMarkdown,
  type FontFile,
  type Section,
  type Token,
} from '@/app/lib/design-system';
import { DURATION, EASE_OUT } from '@/app/lib/motion';

export type ColophonTab = 'colophon' | 'system';

const TABS: { id: ColophonTab; label: string }[] = [
  { id: 'colophon', label: 'Colophon' },
  { id: 'system', label: 'Design system' },
];

const quiet = 'h-7 rounded-box px-2 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink';
const ext = 'underline decoration-black/20 underline-offset-[3px] transition-colors duration-150 ease-out hover:decoration-ink';

const SECTION_IDS = DESIGN_SYSTEM.map((s) => s.id);
const STARTER = DESIGN_SYSTEM.find((s) => s.code)?.code?.text ?? '';

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Fetch a font and save it under the name the starter CSS expects. */
async function downloadFont(f: FontFile) {
  try {
    const res = await fetch(f.href);
    if (!res.ok) throw new Error(String(res.status));
    saveBlob(await res.blob(), f.file);
    return true;
  } catch {
    return false;
  }
}

/** ease-in-out (motion.ts EASE_IN_OUT) as a function of 0–1. */
const easeInOut = (t: number) => {
  // cubic-bezier(0.645, 0.045, 0.355, 1), solved for x by Newton's method.
  const [x1, y1, x2, y2] = [0.645, 0.045, 0.355, 1];
  const bez = (u: number, a: number, b: number) => 3 * a * u * (1 - u) ** 2 + 3 * b * u ** 2 * (1 - u) + u ** 3;
  let u = t;
  for (let i = 0; i < 6; i++) {
    const dx = 3 * x1 * (1 - u) ** 2 + 6 * (x2 - x1) * u * (1 - u) + 3 * (1 - x2) * u ** 2;
    if (Math.abs(dx) < 1e-6) break;
    u -= (bez(u, x1, x2) - t) / dx;
    u = Math.min(1, Math.max(0, u));
  }
  return bez(u, y1, y2);
};

/**
 * Glide the page to `to`: quick for short hops, never longer than 600ms, on the site's
 * ease-in-out (something already on screen moving to a new place). Scrolling yourself
 * (wheel, touch, keys) takes over at once. Returns a promise that settles when it stops.
 */
function glide(to: number) {
  return new Promise<void>((done) => {
    const from = window.scrollY;
    const dist = to - from;
    const ms = Math.min(600, Math.max(280, 240 + Math.abs(dist) * 0.12));
    const t0 = performance.now();
    let raf = 0;
    const stop = () => {
      cancelAnimationFrame(raf);
      ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach((e) => window.removeEventListener(e, stop));
      done();
    };
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach((e) => window.addEventListener(e, stop, { passive: true }));
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      window.scrollTo(0, from + dist * easeInOut(p));
      if (p < 1) raf = requestAnimationFrame(step);
      else stop();
    };
    raf = requestAnimationFrame(step);
  });
}

/**
 * Where you are in the design system, and a smooth way to move. The active section is the
 * last one whose top has passed under the pinned bar (the last one, at the bottom of the
 * page). While a jump glides, the marker waits on its destination instead of ticking
 * through every section on the way.
 */
function useSections(enabled: boolean, barRef: React.RefObject<HTMLDivElement | null>) {
  const reduce = useReducedMotion();
  const [active, setActive] = useState<string>(SECTION_IDS[0]);
  const gliding = useRef(false);
  const offset = useCallback(() => (barRef.current?.getBoundingClientRect().bottom ?? 100) + 20, [barRef]);

  const measure = useCallback(() => {
    if (gliding.current) return;
    // Switching tabs, the sections aren't on the page yet (the other tab is still leaving).
    if (!document.getElementById(SECTION_IDS[0])) return;
    const line = offset();
    let current = SECTION_IDS[0];
    for (const id of SECTION_IDS) {
      const el = document.getElementById(id);
      if (el && el.getBoundingClientRect().top <= line + 1) current = id;
    }
    const doc = document.documentElement;
    const scrolls = doc.scrollHeight > window.innerHeight + 2;
    if (scrolls && window.scrollY > 0 && window.innerHeight + window.scrollY >= doc.scrollHeight - 2) current = SECTION_IDS[SECTION_IDS.length - 1];
    setActive(current);
  }, [offset]);

  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    const onScroll = () => {
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          measure();
        });
    };
    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    const ro = new ResizeObserver(onScroll);
    ro.observe(document.body);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [enabled, measure]);

  const goTo = useCallback(
    (id: string, instant = false) => {
      const el = document.getElementById(id);
      if (!el) return;
      const top = Math.min(
        document.documentElement.scrollHeight - window.innerHeight,
        Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset() + 4),
      );
      setActive(id);
      const url = new URL(window.location.href);
      url.hash = id;
      window.history.replaceState(null, '', url);
      if (instant || reduce || Math.abs(top - window.scrollY) < 2) {
        window.scrollTo(0, top);
        return;
      }
      gliding.current = true;
      glide(top).then(() => {
        gliding.current = false;
        // If you took over mid-glide, the marker follows where you actually are.
        if (Math.abs(window.scrollY - top) > 2) measure();
      });
    },
    [offset, reduce, measure],
  );

  return { active, goTo };
}

/** /colophon: how the library was made, and the design system it follows (copyable as Markdown). */
export default function ColophonView({ initialTab }: { initialTab: ColophonTab }) {
  const [tab, setTab] = useState<ColophonTab>(initialTab);
  const barRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const reduce = useReducedMotion();
  const { active, goTo } = useSections(tab === 'system', barRef);

  const pick = (t: ColophonTab) => {
    if (t === tab) return;
    // Back to the top as the other tab comes in, rather than landing midway down it.
    if (reduce) window.scrollTo(0, 0);
    else glide(0);
    setTab(t);
    const url = new URL(window.location.href);
    if (t === 'system') url.searchParams.set('tab', 'design-system');
    else url.searchParams.delete('tab');
    url.hash = '';
    window.history.replaceState(null, '', url);
  };

  // A link to a section (/colophon?tab=design-system#motion) lands on it.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (tab === 'system' && SECTION_IDS.includes(id)) requestAnimationFrame(() => goTo(id, true));
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // j / k step through sections, like items elsewhere.
  useEffect(() => {
    if (tab !== 'system') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.key !== 'j' && e.key !== 'k')) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const i = SECTION_IDS.indexOf(active);
      const next = SECTION_IDS[Math.min(SECTION_IDS.length - 1, Math.max(0, i + (e.key === 'j' ? 1 : -1)))];
      if (next !== active) {
        e.preventDefault();
        goTo(next);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, active, goTo]);

  const origin = () => window.location.origin;
  async function copy(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(done);
    } catch {
      toast.error('Couldn’t copy');
    }
  }
  const download = (text: string, name: string) => saveBlob(new Blob([text], { type: 'text/markdown;charset=utf-8' }), name);
  async function downloadFonts() {
    // One after another, so the browser doesn't drop any (it may ask once to allow several).
    let failed = 0;
    for (const f of FONTS) if (!(await downloadFont(f))) failed++;
    if (failed) toast.error(`Couldn’t download ${failed} of ${FONTS.length} fonts`);
    else toast.success(`${FONTS.length} fonts downloaded`);
  }

  return (
    <AppShell
      title="Colophon"
      actions={
        tab === 'system' && (
          <span className="-mr-2 flex items-center">
            <button
              type="button"
              onClick={() => copy(designSystemMarkdown(origin()), 'Design system copied as Markdown')}
              className={quiet}
              title="Copy the design system as Markdown"
            >
              Copy
            </button>
            <button
              type="button"
              onClick={() => download(designSystemMarkdown(origin()), 'design-system.md')}
              className={quiet}
              title="Download design-system.md"
            >
              Download .md
            </button>
            <Menu
              label="More ways to take the design system"
              items={[
                {
                  label: 'Copy conversion prompt',
                  onSelect: () => copy(conversionPromptMarkdown(origin()), 'Conversion prompt copied, with the design system'),
                },
                { label: 'Download conversion prompt', onSelect: () => download(conversionPromptMarkdown(origin()), 'rebuild-a-tool.md') },
                { kind: 'divider' },
                { label: 'Copy starter CSS', onSelect: () => copy(STARTER, 'Starter CSS copied') },
                { label: 'Download fonts', onSelect: downloadFonts },
              ]}
              triggerClassName={`${quiet} flex w-7 items-center justify-center`}
              trigger={
                <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
                  <circle cx="3" cy="7" r="1.2" />
                  <circle cx="7" cy="7" r="1.2" />
                  <circle cx="11" cy="7" r="1.2" />
                </svg>
              }
            />
          </span>
        )
      }
    >
      <div className="mx-auto max-w-[880px] px-4 pb-24 md:px-6">
        {/* Pinned under the top bar: the tabs, and on a phone the design system's sections. */}
        <div ref={barRef} className="sticky top-14 z-10 -mx-4 bg-off-white/90 px-4 pb-2 pt-2 backdrop-blur-md md:-mx-6 md:px-6">
          <div className="relative flex gap-1.5" role="tablist" aria-label="Colophon sections">
            <PillOutline active={tab} />
            {TABS.map((t, i) => (
              <button
                key={t.id}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                data-active={tab === t.id ? 'true' : undefined}
                tabIndex={tab === t.id ? 0 : -1}
                onClick={() => pick(t.id)}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                  e.preventDefault();
                  const n = (i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
                  pick(TABS[n].id);
                  tabRefs.current[n]?.focus();
                }}
                className={`relative h-7 rounded-box border px-2.5 transition-colors duration-150 ease-out ${
                  tab === t.id
                    ? 'border-transparent text-ink'
                    : 'border-black/[0.08] bg-black/[0.012] text-muted hover:border-black/[0.16] hover:text-ink'
                }`}
              >
                <span className="relative">{t.label}</span>
              </button>
            ))}
          </div>
          {tab === 'system' && <SectionPills active={active} onPick={goTo} />}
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
            {tab === 'colophon' ? <Colophon onSystem={() => pick('system')} /> : <System active={active} onPick={goTo} />}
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
        A private library of design references, kept for everyday use at work: saved quickly, filed by Claude, found again by type,
        collection, color or a note.
      </p>
      <dl className="mt-6 border-t border-hairline">
        <Row label="Type">
          <p>
            <span className="font-[family-name:var(--font-sans-face)]">Die Grotesk</span> for the interface.
          </p>
          <p>
            <span className="font-[family-name:var(--font-lector)]">Lector FSL</span> for saved titles, notes and anything Claude wrote,
            the same serif as <A href="https://krisaziabor.com">krisaziabor.com</A>.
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
          <p>Claude files new items (a title, a Type, Collections) and plans Research briefs.</p>
          <p>
            Research starts from the library, then searches <A href="https://www.are.na">Are.na</A>, <A href="https://mobbin.com">Mobbin</A> and the open collections of{' '}
            <A href="https://www.metmuseum.org">the Met</A>, <A href="https://www.vam.ac.uk">the V&amp;A</A> and{' '}
            <A href="https://www.clevelandart.org">Cleveland</A>. Go further follows a method from Ibelick’s{' '}
            <A href="https://github.com/ibelick/skills">find-references</A> skill. Much of the site was built with Claude Code, from ideas left with <kbd className="font-sans">i</kbd>.
          </p>
        </Row>
        <Row label="Inspiration">
          <p>
            <A href="https://recent.design">recent.design</A> for the grid, <A href="https://archive.saman.design">Saman Archive</A> and the{' '}
            <A href="https://www.chris-wang.com/collection">Chris Wang Collection</A> for the idea of a personal archive, and Superhuman for
            working from the keyboard.
          </p>
        </Row>
        <Row label="Rules">
          <p>
            Everything above follows one{' '}
            <button type="button" onClick={onSystem} className={ext}>
              design system
            </button>
            , which can be copied as Markdown for other projects, with the fonts and a starter stylesheet. Its ··· menu also has a
            prompt for rebuilding another tool in it. What changed and when is in the{' '}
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

type Nav = { active: string; onPick: (id: string) => void };

/** Desktop: the section list beside the content, with a marker that follows you down. */
function System({ active, onPick }: Nav) {
  return (
    <div className="grid gap-10 pt-6 md:grid-cols-[160px_1fr]">
      <nav className="hidden md:block" aria-label="Design system sections">
        <ol className="sticky top-[112px] flex flex-col">
          {DESIGN_SYSTEM.map((s) => (
            <li key={s.id} className="relative">
              {active === s.id && (
                <motion.span
                  layoutId="ds-section"
                  className="absolute -left-3 top-1/2 -mt-[7px] h-3.5 w-[2px] rounded-full bg-ink"
                  transition={{ duration: DURATION.standard, ease: EASE_OUT }}
                />
              )}
              <a
                href={`#${s.id}`}
                aria-current={active === s.id ? 'location' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  onPick(s.id);
                }}
                className={`block py-1 transition-colors duration-150 ease-out hover:text-ink ${active === s.id ? 'text-ink' : 'text-muted'}`}
              >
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

/** Phone: the sections as a row of pills under the tabs, keeping the current one in view. */
function SectionPills({ active, onPick }: Nav) {
  const rowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = rowRef.current;
    const el = row?.querySelector<HTMLElement>(`[data-id="${active}"]`);
    if (!row || !el) return;
    const left = el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2;
    row.scrollTo({ left, behavior: 'smooth' });
  }, [active]);
  return (
    <div ref={rowRef} className="no-scrollbar -mx-4 mt-2 flex gap-1 overflow-x-auto px-4 md:hidden" aria-label="Design system sections">
      {DESIGN_SYSTEM.map((s) => (
        <button
          key={s.id}
          type="button"
          data-id={s.id}
          aria-current={active === s.id ? 'location' : undefined}
          onClick={() => onPick(s.id)}
          className={`relative h-7 shrink-0 whitespace-nowrap rounded-full px-2.5 transition-colors duration-150 ease-out ${
            active === s.id ? 'text-off-white' : 'text-muted'
          }`}
        >
          {active === s.id && (
            <motion.span
              layoutId="ds-pill"
              // Set here (not only as a class) so the slide keeps the corners round.
              style={{ borderRadius: 999 }}
              className="absolute inset-0 rounded-full bg-ink"
              transition={{ duration: DURATION.standard, ease: EASE_OUT }}
            />
          )}
          <span className="relative">{s.title}</span>
        </button>
      ))}
    </div>
  );
}

function SectionView({ s }: { s: Section }) {
  return (
    <section id={s.id} className="scroll-mt-28 border-b border-hairline py-8 first:pt-0 last:border-0">
      <h2 className="font-content text-[16px] italic text-muted">{s.title}</h2>
      {s.intro && <p className="mt-2 max-w-[620px] font-content text-[16px] leading-[1.55]">{s.intro}</p>}
      {s.tokens && <TokenTable section={s} />}
      {s.id === 'type' && <FontFiles />}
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
      {s.code && <CodeBlock code={s.code.text} />}
    </section>
  );
}

/** The font files, each with a specimen and a download. */
function FontFiles() {
  const [busy, setBusy] = useState<string | null>(null);
  async function get(f: FontFile) {
    setBusy(f.file);
    const ok = await downloadFont(f);
    setBusy(null);
    if (ok) toast.success(`Downloaded ${f.file}`);
    else toast.error(`Couldn’t download ${f.family} ${f.style}`);
  }
  return (
    <div className="mt-5">
      <h3 className="font-content italic text-muted">Font files</h3>
      <ul className="mt-2 border-t border-hairline">
        {FONTS.map((f) => (
          <li key={f.file} className="grid grid-cols-[40px_1fr_auto] items-center gap-3 border-b border-hairline py-2">
            <span
              aria-hidden
              className="text-[20px] leading-none text-ink"
              style={{
                fontFamily: f.family === 'Lector FSL' ? 'var(--font-lector)' : 'var(--font-sans-face)',
                fontWeight: f.weight,
                fontStyle: f.italic ? 'italic' : 'normal',
              }}
            >
              Aa
            </span>
            <span className="min-w-0">
              <span className="text-ink">
                {f.family} {f.style}
              </span>
              <span className="text-ink/65"> {f.use}</span>
            </span>
            <button
              type="button"
              onClick={() => get(f)}
              disabled={busy === f.file}
              className={`${quiet} -mr-2 whitespace-nowrap disabled:text-black/30`}
              title={`Save as ${f.file}`}
            >
              {busy === f.file ? 'Downloading…' : 'Download'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CodeBlock({ code }: { code: string }) {
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      toast.success('Starter CSS copied');
    } catch {
      toast.error('Couldn’t copy');
    }
  }
  return (
    <div className="mt-5 overflow-hidden rounded-box border border-hairline bg-surface">
      <div className="flex items-center justify-between border-b border-hairline py-1 pl-4 pr-1.5">
        <span className="font-content italic text-muted">starter.css</span>
        <button type="button" onClick={copyCode} className={quiet}>
          Copy
        </button>
      </div>
      <pre className="max-h-[420px] overflow-auto p-4 font-mono text-[12px] leading-[1.55] text-ink/85">
        <code>{code}</code>
      </pre>
    </div>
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
