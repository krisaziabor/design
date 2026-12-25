import css from './picker.css';
import { looksPublic } from '../../nextjs-app/app/lib/public-host.ts';
import { describe, levelsAt, LINK } from './targets.js';

/**
 * The picker, drawn over the page you're on. Point at something and it's outlined; the bar
 * lists every level from the whole page in. Click (or ↵) saves the outlined one to the
 * library's review queue. ↑ ↓ step out and in, L saves only the page's link, Esc finishes. The page never sees the
 * clicks or keys it uses, and nothing is left behind when it closes.
 */

const LINGER = { done: 5000, partial: 8000, failed: 6000, working: Infinity };
/** A picture copied straight from the page is passed along whole up to here; bigger ones the library fetches itself. */
const COPY_LIMIT = 3.5 * 1024 * 1024;

const ask = (msg) => chrome.runtime.sendMessage(msg);
const frames = (n) => new Promise((r) => (n ? requestAnimationFrame(() => frames(n - 1).then(r)) : r()));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

function createPicker() {
  const host = document.createElement('library-picker');
  const shadow = host.attachShadow({ mode: DEV ? 'open' : 'closed' });
  shadow.append(h('style', { textContent: css }));
  const chip = h('div', { className: 'chip' });
  const mark = h('div', { className: 'mark' }, chip);
  mark.style.opacity = '0';
  const levelsEl = h('div', { className: 'levels' });
  const bar = h(
    'div',
    { className: 'bar', role: 'toolbar', ariaLabel: 'Save to Library' },
    levelsEl,
    h('span', { className: 'rule' }),
    h('button', {
      className: 'quiet',
      type: 'button',
      textContent: 'Link only',
      title: 'Save the link, with the site’s own preview image  l',
      // Nothing on the page is being saved, so nothing on it is outlined.
      onpointerenter: () => (mark.style.opacity = '0'),
      onpointerleave: () => picking && place(false),
      onclick: () => save(LINK),
    }),
    h('button', { className: 'quiet', type: 'button', textContent: 'Done', title: 'Stop picking  esc', onclick: () => stop() }),
  );
  const dock = h('div', { className: 'dock' });
  shadow.append(h('div', { className: 'root' }, mark, dock));
  // What happens in here is nobody else's business (a page may close its menu on any click it hears).
  for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'wheel']) host.addEventListener(t, (e) => e.stopPropagation());

  let picking = false;
  let levels = [];
  let at = 0;
  let point = null;
  let toastEl = null;
  let toastTimer = 0;
  let latest = 0;
  let busy = false;

  // ── Drawing ──

  function place(glide) {
    const level = levels[at];
    if (!level) return void (mark.style.opacity = '0');
    const r = level.el ? level.el.getBoundingClientRect() : { x: 6, y: 6, width: document.documentElement.clientWidth - 12, height: innerHeight - 12 };
    mark.classList.toggle('glide', glide && mark.style.opacity === '1');
    mark.classList.toggle('page', !level.el);
    mark.classList.toggle('small', r.width < 150 || r.height < 44);
    mark.classList.toggle('below', r.y < 36);
    mark.style.transform = `translate(${r.x}px, ${r.y}px)`;
    mark.style.width = `${r.width}px`;
    mark.style.height = `${r.height}px`;
    mark.style.opacity = '1';
    const size = level.size ?? (level.el ? [Math.round(r.width), Math.round(r.height)] : null);
    chip.replaceChildren(level.name, ...(size ? [' ', h('span', { textContent: `${size[0]} × ${size[1]}` })] : []));
  }

  function drawLevels() {
    // The page, then the innermost four; anything between is an ellipsis.
    const keep = levels.map((_, i) => i).filter((i) => i === 0 || i >= levels.length - 4);
    levelsEl.replaceChildren(
      ...keep.flatMap((i, n) => [
        n > 0 && h('span', { className: 'sep', textContent: i - keep[n - 1] > 1 ? '… ›' : '›', ariaHidden: 'true' }),
        h('button', {
          className: 'level',
          type: 'button',
          textContent: levels[i].name,
          title: `Save  ↵${levels.length > 1 ? '   out and in  ↑ ↓' : ''}`,
          ariaPressed: String(i === at),
          onpointerenter: () => select(i),
          onclick: () => save(),
        }),
      ]).filter(Boolean),
    );
  }

  function select(i) {
    if (i === at || !levels[i]) return;
    at = i;
    place(true);
    [...levelsEl.querySelectorAll('.level')].forEach((b) => (b.ariaPressed = 'false'));
    drawPressed();
  }
  function drawPressed() {
    const keep = levels.map((_, i) => i).filter((i) => i === 0 || i >= levels.length - 4);
    const buttons = levelsEl.querySelectorAll('.level');
    const n = keep.indexOf(at);
    // Stepped onto one the ellipsis was hiding: nothing in the bar to light up, the outline shows it.
    if (n >= 0) buttons[n].ariaPressed = 'true';
  }

  function aim(x, y) {
    point = { x, y };
    const next = levelsAt(x, y, host);
    if (next.length === levels.length && next.every((l, i) => l.el === levels[i].el)) return;
    levels = next;
    at = levels.length - 1;
    place(true);
    drawLevels();
  }

  // ── Toast ──

  function toast(state, parts, action) {
    clearTimeout(toastTimer);
    const next = h(
      'div',
      { className: `toast enter${action ? ' acts' : ''}`, role: state === 'failed' ? 'alert' : 'status' },
      h('span', { className: `dot ${state}` }),
      h('span', {}, ...parts),
      action && h('button', { type: 'button', textContent: action.label, onclick: () => (action.run(), dismiss()) }),
    );
    if (toastEl) toastEl.replaceWith(next);
    else dock.prepend(next);
    toastEl = next;
    const linger = () => Number.isFinite(LINGER[state]) && (toastTimer = setTimeout(dismiss, LINGER[state]));
    next.onpointerenter = () => clearTimeout(toastTimer);
    next.onpointerleave = linger;
    linger();
  }
  function dismiss() {
    clearTimeout(toastTimer);
    leave(toastEl);
    toastEl = null;
  }
  function leave(el) {
    if (!el) return;
    el.classList.replace('enter', 'leave');
    setTimeout(() => {
      el.remove();
      // The last thing to go takes the rest with it.
      if (!picking && !toastEl) host.remove();
    }, 160);
  }

  const titled = (before, title, after) => [before, h('span', { className: 'title', textContent: `“${title.length > 34 ? `${title.slice(0, 33).replace(/[\s.,:;|·—–-]+$/, '')}…` : title}”` }), after];

  // ── Saving ──

  /** Scroll something half off the screen into view, and say where it ended up. */
  async function reveal(el) {
    let r = el.getBoundingClientRect();
    const off = r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth;
    if (off) {
      el.scrollIntoView({ block: r.height > innerHeight ? 'start' : 'center', inline: 'nearest', behavior: 'instant' });
      await wait(180);
      r = el.getBoundingClientRect();
    }
    const x = Math.max(0, r.left);
    const y = Math.max(0, r.top);
    return { x, y, width: Math.min(innerWidth, r.right) - x, height: Math.min(innerHeight, r.bottom) - y };
  }

  /** The picture's own bytes, when the page is allowed them (and only the page may be: a signed-in site, a pasted image). */
  async function copyOf(level) {
    const url = level.mediaUrl;
    // X hands over a shrunken copy here; the library asks it for the original.
    if (level.kind !== 'picture' || !url || /^https:\/\/pbs\.twimg\.com\//.test(url)) return null;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      const blob = res.ok ? await res.blob() : null;
      if (!blob || !/^image\/(png|jpeg|webp|gif|avif|svg\+xml)$/.test(blob.type)) return null;
      if (blob.size > (/^https?:/.test(url) ? COPY_LIMIT : 20 * 1024 * 1024)) return null;
      return await new Promise((resolve, reject) => {
        const f = new FileReader();
        f.onload = () => resolve(f.result);
        f.onerror = reject;
        f.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }

  async function save(level = levels[at]) {
    if (!level || busy) return;
    busy = true;
    const mine = ++latest;
    const say = (...a) => mine === latest && toast(...a);
    const info = describe(level);
    const from = { x: scrollX, y: scrollY };
    let shot = null;
    if (level.kind !== 'link') try {
      const rect = level.el ? await reveal(level.el) : null;
      host.classList.add('away');
      await frames(2);
      shot = await ask({ type: 'shoot', rect, pageWidth: innerWidth });
    } catch (e) {
      shot = { state: 'failed' };
    }
    host.classList.remove('away');
    if (scrollX !== from.x || scrollY !== from.y) scrollTo({ left: from.x, top: from.y, behavior: 'instant' });
    busy = false;
    // The whole page is one thing; a picture is often one of several.
    if (level.kind === 'page' || level.kind === 'link') stop(true);
    else place(false);
    if (!shot?.id && level.kind !== 'link') return say('failed', ['Couldn’t take the picture. Reload the page and try again']);

    say('working', ['Saving…']);
    try {
      const r = await ask({ type: 'save', shot: shot?.id, payload: info, original: await copyOf(level) });
      const review = { label: 'Review', run: () => ask({ type: 'open', path: '/review' }) };
      if (r.state === 'saved') say('done', titled(level.kind === 'link' ? 'Saved the link to ' : 'Saved ', info.title, ' to review'), review);
      else if (r.state === 'signin') say('partial', ['Signed out of the library. It’s kept here and sends after signing in'], { label: 'Sign in', run: () => ask({ type: 'open', path: '/signin?next=/review' }) });
      else if (r.state === 'waiting') say('partial', ['Couldn’t reach the library. It’s kept here and will send next time']);
      else say('failed', [r.message ?? 'Couldn’t save that']);
    } catch {
      say('failed', ['Couldn’t save that. Reload the page and try again']);
    }
  }

  // ── Listening, ahead of the page ──

  const ours = (e) => e.target === host;
  const swallow = (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const onMove = (e) => {
    if (ours(e)) return;
    e.stopImmediatePropagation();
    if (!busy) aim(e.clientX, e.clientY);
  };
  const onPress = (e) => {
    if (!ours(e)) swallow(e);
  };
  const onClick = (e) => {
    if (ours(e)) return;
    swallow(e);
    if (e.button !== 0 || busy) return;
    aim(e.clientX, e.clientY);
    save();
  };
  const onKey = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // A button of ours that has focus keeps its own Enter.
    if (e.key === 'Enter' && shadow.activeElement) return;
    const act = {
      Escape: () => stop(),
      Enter: () => save(),
      ArrowUp: () => select(at - 1),
      ArrowDown: () => select(at + 1),
      l: () => save(LINK),
    }[e.key];
    if (!act) return;
    swallow(e);
    act();
  };
  const onScroll = () => requestAnimationFrame(() => picking && !busy && place(false));

  const EVENTS = [
    ['pointermove', onMove],
    ['mousemove', onPress],
    ['pointerover', onPress],
    ['mouseover', onPress],
    ['pointerdown', onPress],
    ['pointerup', onPress],
    ['mousedown', onPress],
    ['mouseup', onPress],
    // Touches only stop here: cancelling one would cancel the click that follows it.
    ['touchstart', (e) => ours(e) || e.stopImmediatePropagation()],
    ['touchend', (e) => ours(e) || e.stopImmediatePropagation()],
    ['dblclick', onPress],
    ['auxclick', onPress],
    ['click', onClick],
    ['keydown', onKey],
    ['scroll', onScroll],
    ['resize', onScroll],
  ];
  const CURSOR = 'library-picking';
  const cursor = h('style', { textContent: `html.${CURSOR}, html.${CURSOR} * { cursor: crosshair !important } html.${CURSOR} iframe { pointer-events: none !important }` });

  function show() {
    if (!host.isConnected) document.documentElement.append(host);
    // The top layer keeps it above dialogs, whatever their z-index.
    try {
      host.popover = 'manual';
      if (host.matches(':popover-open')) host.hidePopover();
      host.showPopover();
    } catch {}
  }

  function start() {
    if (picking) return;
    show();
    if (!looksPublic(location.href)) return toast('failed', ['This page isn’t on the open web, so nothing from it can be saved']);
    picking = true;
    document.documentElement.append(cursor);
    document.documentElement.classList.add(CURSOR);
    for (const [t, fn] of EVENTS) addEventListener(t, fn, { capture: true, passive: false });
    levels = [{ kind: 'page', name: 'Whole page', el: null }];
    at = 0;
    if (point) aim(point.x, point.y);
    place(false);
    drawLevels();
    bar.className = 'bar enter';
    dock.append(bar);
  }

  function stop(keepHost = false) {
    if (!picking) return dismiss();
    picking = false;
    for (const [t, fn] of EVENTS) removeEventListener(t, fn, { capture: true });
    document.documentElement.classList.remove(CURSOR);
    cursor.remove();
    mark.style.opacity = '0';
    levels = [];
    bar.classList.replace('enter', 'leave');
    setTimeout(() => {
      if (picking) return;
      bar.remove();
      if (!toastEl && !keepHost) host.remove();
    }, 160);
  }

  ask({ type: 'fonts' })
    .then(async ({ grotesk, serif }) => {
      const load = async (name, data) => {
        if (!data) return;
        const face = new FontFace(name, Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer);
        document.fonts.add(await face.load());
      };
      await Promise.all([load('Library Grotesk', grotesk), load('Library Lector', serif)]);
    })
    .catch(() => {});

  return { toggle: () => (picking ? stop() : start()) };
}

// Pressing the button again runs this file again: the same picker opens or closes.
globalThis.__libraryPicker ??= createPicker();
globalThis.__libraryPicker.toggle();
