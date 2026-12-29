'use client';

/* ─────────────────────────────────────────────────────────
 * WRITING THE INTRODUCTION
 *
 * Written where it's read, on the collection page: click and type. Selecting words
 * offers Link to a design (⌘K); the caret in a link offers Open, Change and Unlink.
 *
 * The browser's own editing does the work (so undo, spelling and dictation all behave);
 * this only keeps it to paragraphs and links, and reads the words back out to save.
 * A link is an <a href="#item-…">, which the browser knows to end when typing goes on
 * past it. Its number is an attribute drawn by the stylesheet, so it's never part of the words.
 * ───────────────────────────────────────────────────────── */

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { footnotes, spokenTitle, tidyIntro, type Intro, type IntroSpan } from '@/app/lib/collection-page';
import type { LibraryItem } from '@/app/lib/library-types';
import { DURATION, EASE_OUT } from '@/app/lib/motion';
import { hostOf } from '@/app/lib/related';
import { patchJson, useAutosave } from './autosave';
import { INTRO } from './IntroText';
import { usePeek } from './ItemPeek';

const HREF = '#item-';
const NONE: string[] = [];
const idOf = (a: Element | null) => (a?.getAttribute('href')?.startsWith(HREF) ? decodeURIComponent(a.getAttribute('href')!.slice(HREF.length)) : null);

function fill(root: HTMLElement, intro: Intro) {
  root.replaceChildren(
    ...(intro.length ? intro : [[]]).map((p) => {
      const el = document.createElement('p');
      for (const s of p) {
        if (!s.item) el.append(s.text);
        else {
          const a = document.createElement('a');
          a.href = HREF + encodeURIComponent(s.item);
          a.textContent = s.text;
          el.append(a);
        }
      }
      if (!el.childNodes.length) el.append(document.createElement('br'));
      return el;
    }),
  );
}

/** The words and links in the editor, whatever elements the browser has put around them. */
function read(root: HTMLElement): Intro {
  const out: Intro = [];
  let line: IntroSpan[] | null = null;
  const walk = (node: Node, item: string | null) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? '').replace(/\u00a0/g, ' ').replace(/\u200b/g, '');
      if (text) (line ??= []).push({ text, item });
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (node.tagName === 'BR') {
      // The one that holds an empty line open, or ends one, isn't a line of its own.
      if (node.nextSibling) (line ??= []).push({ text: '\n', item: null });
      return;
    }
    const block = node.tagName === 'P' || node.tagName === 'DIV';
    if (block) {
      if (line) out.push(line);
      line = [];
    }
    node.childNodes.forEach((c) => walk(c, item ?? idOf(node)));
    if (block) {
      out.push(line ?? []);
      line = null;
    }
  };
  root.childNodes.forEach((c) => walk(c, null));
  if (line) out.push(line);
  return tidyIntro(out);
}

type Spot = { rect: DOMRect; /** The link the caret is in. */ link: HTMLAnchorElement | null };

export default function IntroEditor({
  collectionId,
  intro,
  items,
  lit = NONE,
  onChange,
  onNotes,
  onOpen,
  onPeek,
}: {
  collectionId: string;
  intro: Intro;
  /** What words can lead to: everything in the collection. */
  items: LibraryItem[];
  /** Items being pointed at elsewhere on the page: their words are marked. */
  lit?: string[];
  /** What the words lead to, in order, whenever that changes: the footnotes' numbers. */
  onNotes?: (ids: string[]) => void;
  /** As it's written, so the page keeps it while the save is on its way. */
  onChange?: (intro: Intro) => void;
  onOpen: (id: string) => void;
  onPeek?: (id: string | null) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [empty, setEmpty] = useState(!intro.length);
  const [focused, setFocused] = useState(false);
  const [spot, setSpot] = useState<Spot | null>(null);
  /** The words being linked, while something is chosen for them. */
  const [picking, setPicking] = useState<{ range: Range; rect: DOMRect } | null>(null);
  const byId = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);
  const { push, flush, state } = useAutosave<Intro>((value, leaving) => patchJson('/api/library-collections', { id: collectionId, intro: value }, leaving));
  const [noted, setNoted] = useState<string[]>(() => [...footnotes(intro).keys()].filter((id) => byId.has(id)));
  const notes = useMemo(() => new Map(noted.map((id, i) => [id, i + 1])), [noted]);
  const { peeking, show, hide, close, card } = usePeek(byId, notes, onOpen);
  useEffect(() => onPeek?.(peeking), [peeking, onPeek]);

  // Filled once: from then on the browser owns it, and React must not redraw over the caret.
  useLayoutEffect(() => {
    if (root.current) fill(root.current, intro);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collectionId]);

  /** Number the links again: one may have come, gone or moved. */
  const number = useCallback(
    (now: Intro) => {
      const ids = [...footnotes(now).keys()].filter((id) => byId.has(id));
      setNoted((was) => (was.join() === ids.join() ? was : ids));
      root.current?.querySelectorAll('a').forEach((a) => {
        const n = ids.indexOf(idOf(a) ?? '') + 1;
        a.classList.toggle('footnote', n > 0);
        if (n) a.dataset.note = String(n);
        else delete a.dataset.note;
      });
    },
    [byId],
  );
  useEffect(() => {
    if (root.current) number(read(root.current));
  }, [number, collectionId]);
  useEffect(() => onNotes?.(noted), [noted, onNotes]);
  useEffect(() => {
    root.current?.querySelectorAll('a').forEach((a) => {
      const id = idOf(a);
      a.toggleAttribute('data-lit', id !== null && (id === peeking || lit.includes(id)));
    });
  }, [lit, peeking, noted]);

  const changed = useCallback(() => {
    if (!root.current) return;
    const next = read(root.current);
    number(next);
    setEmpty(!next.length && root.current.childNodes.length < 2);
    onChange?.(next);
    push(next);
  }, [number, onChange, push]);

  // Words and links only: no bold, no lists, nothing dropped in with its own styling.
  // (React's onBeforeInput isn't the browser's, and doesn't say what kind of change it is.)
  useEffect(() => {
    const el = root.current;
    const only = (e: InputEvent) => {
      if (e.inputType.startsWith('format') || e.inputType === 'insertFromDrop' || /^insert(Un)?[Oo]rderedList$/.test(e.inputType)) e.preventDefault();
    };
    el?.addEventListener('beforeinput', only);
    return () => el?.removeEventListener('beforeinput', only);
  }, []);

  // Where the selection is, for the bar beside it.
  useEffect(() => {
    const look = () => {
      const sel = window.getSelection();
      const el = root.current;
      if (!el || !sel?.rangeCount || !el.contains(sel.anchorNode) || !el.contains(sel.focusNode)) return setSpot(null);
      const at = sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement;
      const a = at?.closest('a') ?? null;
      const link = a && idOf(a) && el.contains(a) ? a : null;
      const range = sel.getRangeAt(0);
      if (link && (sel.isCollapsed || link.contains(sel.focusNode))) return setSpot({ rect: link.getBoundingClientRect(), link });
      if (sel.isCollapsed || !sel.toString().trim()) return setSpot(null);
      setSpot({ rect: range.getBoundingClientRect(), link: null });
    };
    document.addEventListener('selectionchange', look);
    window.addEventListener('scroll', look, true);
    return () => {
      document.removeEventListener('selectionchange', look);
      window.removeEventListener('scroll', look, true);
    };
  }, []);

  /** Choose something for the selected words, or something else for the link the caret is in. */
  const pick = useCallback(() => {
    if (!spot) return;
    const range = document.createRange();
    if (spot.link) range.selectNodeContents(spot.link);
    else {
      const chosen = window.getSelection()!.getRangeAt(0);
      range.setStart(...edge(chosen, 'start'));
      range.setEnd(...edge(chosen, 'end'));
    }
    close();
    setPicking({ range, rect: spot.rect });
  }, [spot, close]);

  // The words stay marked while the field for finding a design has the focus.
  useEffect(() => {
    const marks = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
    const Mark = (window as unknown as { Highlight?: new (r: Range) => unknown }).Highlight;
    if (!picking || !marks || !Mark) return;
    marks.set('intro-picking', new Mark(picking.range));
    return () => void marks.delete('intro-picking');
  }, [picking]);

  const select = (range: Range) => {
    root.current?.focus({ preventScroll: true });
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    return sel;
  };
  const done = (id: string | null) => {
    if (!picking) return;
    const sel = select(picking.range);
    setPicking(null);
    if (!id) return;
    document.execCommand('createLink', false, HREF + encodeURIComponent(id));
    sel?.collapseToEnd();
    changed();
  };
  const unlink = () => {
    if (!spot?.link) return;
    const range = document.createRange();
    range.selectNodeContents(spot.link);
    const sel = select(range);
    document.execCommand('unlink');
    sel?.collapseToEnd();
    changed();
  };

  const linkUnder = (e: React.PointerEvent) => {
    const a = (e.target as Element).closest('a');
    return a && idOf(a) ? a : null;
  };
  const linked = spot?.link ? byId.get(idOf(spot.link) ?? '') ?? null : null;

  return (
    <div className="relative max-w-[560px]">
      <div className="-mx-2 -my-1 rounded-box px-2 py-1 transition-colors duration-150 ease-out focus-within:bg-black/[0.03] hover:bg-black/[0.03]">
        <div className="relative">
          {empty && (
            <p aria-hidden className="pointer-events-none absolute inset-0 truncate leading-[1.55] text-muted">
              Write an introduction…
            </p>
          )}
          <div
            ref={root}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline
            aria-label="Introduction"
            spellCheck
            className={`${INTRO} min-h-[1.55em] outline-none`}
            onFocus={() => {
              setFocused(true);
              document.execCommand('defaultParagraphSeparator', false, 'p');
            }}
            onBlur={() => {
              setFocused(false);
              void flush();
            }}
            onInput={changed}
            onPaste={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const text = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').trim();
              text.split(/\n+/).forEach((p, i) => {
                if (i) document.execCommand('insertParagraph');
                document.execCommand('insertText', false, p);
              });
            }}
            onDrop={(e) => e.preventDefault()}
            onClick={(e) => {
              if ((e.target as Element).closest('a')) e.preventDefault();
            }}
            onPointerOver={(e) => {
              const a = linkUnder(e);
              if (a && !picking && spot?.link !== a) show(a, idOf(a)!, e.clientY);
            }}
            onPointerOut={(e) => linkUnder(e) && hide()}
            onKeyDown={(e) => {
              // The page's own shortcuts stay out of the writing.
              e.stopPropagation();
              const mod = e.metaKey || e.ctrlKey;
              if (mod && ['b', 'i', 'u'].includes(e.key.toLowerCase())) e.preventDefault();
              if (mod && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                pick();
              }
              if (e.key === 'Escape') e.currentTarget.blur();
            }}
          />
        </div>
      </div>
      <p aria-live="polite" className={`absolute right-0 top-full pt-1.5 text-muted transition-opacity duration-150 ease-out ${focused && state !== 'idle' ? 'opacity-100' : 'opacity-0'}`}>
        {state === 'saving' ? 'Saving…' : 'Saved'}
      </p>

      {card}
      <Bar
        at={focused && !picking ? spot : null}
        linked={linked}
        onPick={pick}
        onOpen={() => linked && onOpen(linked.id)}
        onUnlink={unlink}
      />
      <Picker at={picking?.rect ?? null} items={items} onDone={done} />
    </div>
  );
}

const WORD = /[\p{L}\p{N}’']/u;
/** Where the chosen words start or end: whole words, without the spaces around them, however roughly they were selected. */
function edge(r: Range, which: 'start' | 'end'): [Node, number] {
  const start = which === 'start';
  const node = start ? r.startContainer : r.endContainer;
  let at = start ? r.startOffset : r.endOffset;
  if (node.nodeType !== Node.TEXT_NODE) return [node, at];
  const text = node.textContent ?? '';
  if (start) {
    while (at < text.length && /\s/.test(text[at])) at++;
    while (at > 0 && at < text.length && WORD.test(text[at]) && WORD.test(text[at - 1])) at--;
  } else {
    while (at > 0 && /\s/.test(text[at - 1])) at--;
    while (at > 0 && at < text.length && WORD.test(text[at - 1]) && WORD.test(text[at])) at++;
  }
  return [node, at];
}

export const CARD = 'fixed z-[70] rounded-[8px] border border-black/[0.08] bg-off-white text-[14px] leading-[1.4] text-ink shadow-[0_1px_2px_rgba(0,0,0,0.04),0_16px_40px_-16px_rgba(0,0,0,0.3)]';
const pill = 'h-7 rounded-box px-2 text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink';

const useMounted = () => {
  const [on, set] = useState(false);
  useEffect(() => set(true), []);
  return on;
};

function Bar({ at, linked, onPick, onOpen, onUnlink }: { at: Spot | null; linked: LibraryItem | null; onPick: () => void; onOpen: () => void; onUnlink: () => void }) {
  if (!useMounted()) return null;
  return createPortal(
    <AnimatePresence>
      {at && (
        <motion.div
          key="bar"
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
          transition={{ duration: DURATION.fast, ease: EASE_OUT }}
          // Pressing it leaves the selection, and the caret, where they are.
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          style={{ left: Math.max(8, Math.min(at.rect.left, window.innerWidth - 240)), top: at.rect.bottom + 6 }}
          className={`${CARD} flex items-center p-0.5`}
        >
          {at.link ? (
            <>
              {linked ? (
                <button type="button" className={pill} onClick={onOpen}>
                  Open
                </button>
              ) : (
                <span className="px-2 text-muted">No longer in this collection</span>
              )}
              <button type="button" className={pill} onClick={onPick} title="Link to something else  ⌘K">
                Change…
              </button>
              <button type="button" className={pill} onClick={onUnlink}>
                Unlink
              </button>
            </>
          ) : (
            <button type="button" className={pill} onClick={onPick} title="⌘K">
              Link to a design…
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

const ACROSS = 4;

/** Everything in the collection, by its picture, narrowed by typing. */
function Picker({ at, items, onDone }: { at: DOMRect | null; items: LibraryItem[]; onDone: (id: string | null) => void }) {
  const mounted = useMounted();
  if (!mounted) return null;
  return createPortal(<AnimatePresence>{at && <PickerCard key="picker" at={at} items={items} onDone={onDone} />}</AnimatePresence>, document.body);
}

function PickerCard({ at, items, onDone }: { at: DOMRect; items: LibraryItem[]; onDone: (id: string | null) => void }) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const card = useRef<HTMLDivElement>(null);
  const found = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((it) => {
      const all = [it.title, hostOf(it.url), it.look, it.caption, it.creator?.name, it.resourceGroup, ...it.noteText].filter(Boolean).join(' ').toLowerCase();
      return words.every((w) => all.includes(w));
    });
  }, [items, q]);
  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    card.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const finish = useRef(onDone);
  finish.current = onDone;
  useEffect(() => {
    const away = (e: PointerEvent) => {
      if (!card.current?.contains(e.target as Node)) finish.current(null);
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, []);

  const height = 340;
  const below = at.bottom + height + 14 < window.innerHeight || at.top < height;
  return (
    <motion.div
      ref={card}
      role="dialog"
      aria-label="Link to a design"
      initial={{ opacity: 0, y: below ? -4 : 4, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.1 } }}
      transition={{ duration: DURATION.fast, ease: EASE_OUT }}
      style={{
        left: Math.max(8, Math.min(at.left, window.innerWidth - 368)),
        ...(below ? { top: Math.min(at.bottom + 6, window.innerHeight - height - 8) } : { bottom: window.innerHeight - at.top + 6 }),
        maxHeight: height,
      }}
      className={`${CARD} flex w-[360px] max-w-[calc(100vw-16px)] flex-col overflow-hidden`}
    >
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: ACROSS, ArrowUp: -ACROSS }[e.key];
          // Along the words while there are some; across the pictures when there aren't.
          if (by && (Math.abs(by) > 1 || !q)) {
            e.preventDefault();
            setActive((a) => Math.max(0, Math.min(found.length - 1, a + by)));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (found[active]) onDone(found[active].id);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onDone(null);
          }
        }}
        placeholder="Find a design or resource…"
        aria-label="Find a design or resource"
        spellCheck={false}
        className="h-10 shrink-0 border-b border-hairline bg-transparent px-3 outline-none placeholder:text-muted"
      />
      <div className="min-h-0 overflow-y-auto overscroll-contain p-2">
        {found.length === 0 && <p className="px-1 py-1.5 text-muted">Nothing like that in this collection.</p>}
        <div className="grid grid-cols-4 gap-1.5">
          {found.map((it, i) => (
            <button
              key={it.id}
              type="button"
              data-active={i === active}
              onPointerEnter={() => setActive(i)}
              onClick={() => onDone(it.id)}
              title={spokenTitle(it.title) ?? hostOf(it.url) ?? undefined}
              aria-label={it.title}
              className={`relative aspect-[4/3] overflow-hidden rounded-tile bg-well ${i === active ? 'shadow-[0_0_0_2px_rgb(var(--ink)/0.7)]' : 'shadow-[0_0_0_1px_rgb(var(--tint)/0.08)]'}`}
            >
              {it.thumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.thumb.replace(/([?&])w=\d+/, '$1w=320')} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center break-words p-1 text-center text-muted">{hostOf(it.url) ?? it.title}</span>
              )}
            </button>
          ))}
        </div>
      </div>
      {found[active] && (
        <p className="shrink-0 truncate border-t border-hairline px-3 py-2 font-content text-muted">{spokenTitle(found[active].title) ?? hostOf(found[active].url) ?? found[active].title}</p>
      )}
    </motion.div>
  );
}
