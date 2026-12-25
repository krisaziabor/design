/** What's under the pointer, and what it's called: the picture or video itself, then each box around it, out to the whole page. */

const MIN_MEDIA = 40;
const MIN_BOX = { width: 80, height: 40 };

const NAMES = {
  header: 'Header', nav: 'Navigation', main: 'Main', footer: 'Footer', section: 'Section', article: 'Article', aside: 'Sidebar',
  figure: 'Figure', form: 'Form', table: 'Table', ul: 'List', ol: 'List', li: 'List item', dialog: 'Dialog', button: 'Button', a: 'Link',
  h1: 'Heading', h2: 'Heading', h3: 'Heading', h4: 'Heading', p: 'Text', blockquote: 'Quote', pre: 'Code', iframe: 'Embed',
};

const parentOf = (el) => el.parentElement ?? (el.getRootNode() instanceof ShadowRoot ? el.getRootNode().host : null);

/** Everything under a point, topmost first, looking inside open shadow roots. */
function stackAt(x, y, host) {
  const out = [];
  const visit = (root) => {
    for (const el of root.elementsFromPoint(x, y)) {
      if (el === host || out.includes(el)) continue;
      if (el.shadowRoot && el.shadowRoot !== root) visit(el.shadowRoot);
      if (!out.includes(el)) out.push(el);
    }
  };
  visit(document);
  return out;
}

const abs = (u) => {
  try {
    return new URL(u, document.baseURI).href;
  } catch {
    return null;
  }
};

/** The biggest version of an <img> that the page offers. */
function bestSource(img) {
  const sets = [img.srcset, ...(img.parentElement?.tagName === 'PICTURE' ? [...img.parentElement.querySelectorAll('source')].map((s) => s.srcset) : [])];
  let best = null;
  for (const set of sets) {
    // "url 640w, url 2x": addresses can hold commas, so split on the ones followed by a space or after a size.
    for (const m of (set || '').matchAll(/(\S*[^,\s])\s+([\d.]+)([wx])\s*(?:,|$)/g)) {
      const size = m[3] === 'w' ? Number(m[2]) : Number(m[2]) * (img.naturalWidth || img.width || 1);
      if (!best || size > best.size) best = { url: abs(m[1]), size };
    }
  }
  const shown = img.currentSrc || img.src;
  return best?.url && best.size > (img.naturalWidth || 0) ? best.url : abs(shown);
}

/** An embedded player's own page, for the ones the library can play or read. */
function embedPage(src) {
  try {
    const u = new URL(src, document.baseURI);
    const yt = /(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname) && u.pathname.match(/^\/embed\/([\w-]{6,})/);
    if (yt) return `https://www.youtube.com/watch?v=${yt[1]}`;
    const vimeo = u.hostname === 'player.vimeo.com' && u.pathname.match(/^\/video\/(\d+)/);
    if (vimeo) return `https://vimeo.com/${vimeo[1]}`;
  } catch {}
  return null;
}

/** The picture or video an element is, if it is one. */
function mediaOf(el) {
  const r = el.getBoundingClientRect();
  if (r.width < MIN_MEDIA || r.height < MIN_MEDIA) return null;
  const tag = el.tagName.toLowerCase();
  if (tag === 'img') return { kind: 'picture', name: 'Picture', mediaUrl: bestSource(el), size: el.naturalWidth ? [el.naturalWidth, el.naturalHeight] : null, alt: el.alt };
  if (tag === 'video') {
    const src = [el.currentSrc, el.src, ...[...el.querySelectorAll('source')].map((s) => s.src)].map((s) => s && abs(s)).find((s) => /^https?:/.test(s ?? '') && !/\.m3u8|\.mpd/.test(s));
    return { kind: 'video', name: 'Video', mediaUrl: src ?? null, posterUrl: el.poster || null, size: el.videoWidth ? [el.videoWidth, el.videoHeight] : null, alt: el.getAttribute('aria-label') };
  }
  if (tag === 'iframe') {
    const page = embedPage(el.src);
    return page ? { kind: 'video', name: 'Video', mediaUrl: null, page, size: null, alt: el.title } : null;
  }
  if (tag === 'canvas' || tag === 'svg') return r.width >= 80 && r.height >= 80 ? { kind: 'picture', name: 'Drawing', mediaUrl: null, size: null, alt: el.getAttribute('aria-label') } : null;
  if (el === document.body || el === document.documentElement) return null;
  const bg = getComputedStyle(el).backgroundImage.match(/url\((['"]?)(.+?)\1\)/);
  // A small tiled texture isn't a picture anyone means to save.
  if (bg && r.width >= 80 && r.height >= 80 && getComputedStyle(el).backgroundRepeat.includes('no-repeat')) return { kind: 'picture', name: 'Picture', mediaUrl: abs(bg[2]), size: null, alt: el.getAttribute('aria-label') };
  if (bg && /cover|contain|100%/.test(getComputedStyle(el).backgroundSize)) return { kind: 'picture', name: 'Picture', mediaUrl: abs(bg[2]), size: null, alt: el.getAttribute('aria-label') };
  return null;
}

const area = (r) => r.width * r.height;
const hasOwnText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim().length > 1);
const isOpaque = (el) => {
  const m = getComputedStyle(el).backgroundColor.match(/rgba?\(([^)]+)\)/);
  const parts = m?.[1].split(/[,/\s]+/).filter(Boolean) ?? [];
  return parts.length === 3 || Number(parts[3] ?? 0) > 0.9;
};

/**
 * The innermost thing at a point. Sites often lay a clear link over a picture, so this looks
 * through anything see-through until it finds one, unless you're on words set over it.
 */
function leafAt(x, y, host) {
  const stack = stackAt(x, y, host);
  if (!stack.length) return null;
  for (const el of stack) {
    const media = mediaOf(el);
    if (media) {
      const top = stack[0];
      if (top !== el && hasOwnText(top) && area(top.getBoundingClientRect()) < area(el.getBoundingClientRect()) * 0.5) break;
      return { el, media, stack };
    }
    if (isOpaque(el)) break;
  }
  return { el: stack[0], media: null, stack };
}

const PAGE = { kind: 'page', name: 'Whole page', el: null };
/** Only the page's address, shown with the preview image the site gives for sharing. Nothing on screen is saved. */
export const LINK = { kind: 'link', name: 'Link only', el: null };

/** Every level at a point, from the whole page in to the innermost. */
export function levelsAt(x, y, host) {
  const leaf = leafAt(x, y, host);
  if (!leaf) return [PAGE];
  const levels = [];
  const wide = document.documentElement.clientWidth;
  const tall = document.documentElement.scrollHeight;
  let last = null;
  for (let el = leaf.el; el && el !== document.body && el !== document.documentElement; el = parentOf(el)) {
    const r = el.getBoundingClientRect();
    const first = el === leaf.el;
    // A box about the size of the page is the page.
    if (r.width > wide * 0.97 && r.height > tall * 0.9 && !(first && leaf.media)) break;
    if (first && leaf.media) {
      levels.unshift({ ...leaf.media, el, stack: leaf.stack });
      last = r;
      continue;
    }
    if (r.width < MIN_BOX.width || r.height < MIN_BOX.height) continue;
    // Wrappers hugging what's inside them say nothing new.
    if (last && area(r) < area(last) * 1.08) continue;
    levels.unshift({ kind: 'section', name: NAMES[el.tagName.toLowerCase()] ?? 'Block', el });
    last = r;
  }
  return [PAGE, ...levels];
}

// ── Where it came from ──────────────────────────────────────────────────────

const TRACKING = /^(utm_\w+|fbclid|gclid|igsh|igshid|mc_cid|mc_eid|ref_src|ref_url|si)$/;

function cleanUrl(raw) {
  const u = new URL(raw);
  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  // Some older apps keep the page's address after the #; anything else there is just a scroll position.
  if (!/^#!?\//.test(u.hash)) u.hash = '';
  return u.href;
}

/** In a feed, a picture's own page is a better source than the feed: the post on X, or the page its link opens. */
function sourceOf(level) {
  if (level.page) return level.page;
  const here = cleanUrl(location.href);
  if (level.kind === 'page' || level.kind === 'section' || level.kind === 'link') return here;
  if (/(^|\.)(x|twitter)\.com$/.test(location.hostname)) {
    const post = level.el.closest('article')?.querySelector('a[href*="/status/"]:has(time)');
    if (post) return cleanUrl(post.href);
    return here;
  }
  const a = level.el.closest('a[href]') ?? level.stack?.find((el) => el.tagName === 'A' && el.href);
  if (!a || a.origin !== location.origin) return here;
  const to = cleanUrl(a.href);
  if (new URL(to).pathname === location.pathname || new URL(to).pathname === '/' || /\.(png|jpe?g|gif|webp|avif|svg|mp4|webm|mov)$/i.test(a.pathname)) return here;
  return to;
}

const meta = (...names) => {
  for (const n of names) {
    const v = document.querySelector(`meta[property="${n}"], meta[name="${n}"]`)?.content?.trim();
    if (v) return v;
  }
  return null;
};

/** What the library needs to know about a level, read from the page you're looking at. */
export function describe(level) {
  const url = sourceOf(level);
  // Apps that change page without reloading leave the first page's description behind.
  const ogUrl = meta('og:url');
  let stale = false;
  try {
    stale = Boolean(ogUrl) && new URL(ogUrl, location.href).pathname !== location.pathname;
  } catch {}
  const preview = level.kind === 'link' && !stale ? meta('og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src') : null;
  const mediaUrl = level.mediaUrl ?? (preview && abs(preview));
  const alt = level.alt?.trim();
  return {
    kind: level.kind,
    url,
    linked: new URL(url).pathname !== location.pathname || new URL(url).hostname !== location.hostname,
    title: document.title.replace(/^\(\d+\+?\)\s*/, '') || location.hostname,
    siteName: meta('og:site_name', 'application-name'),
    description: (alt && alt.length > 3 ? alt : null) ?? (stale ? null : meta('og:description', 'description')),
    mediaUrl: /^https?:/.test(mediaUrl ?? '') ? mediaUrl : null,
    posterUrl: /^https?:/.test(level.posterUrl ?? '') ? level.posterUrl : null,
  };
}
