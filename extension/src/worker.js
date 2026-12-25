import { put } from '@vercel/blob/client';
import { looksPublic } from '../../nextjs-app/app/lib/public-host.ts';
import { drop, keep, waiting } from './outbox.js';

/**
 * The part with no page: opens the picker, takes screenshots, and sends what you saved to
 * the library's review queue with the sign-in you already have there. It can only see a
 * tab after you press its button in that tab.
 */

/** Vercel turns away requests over 4.5 MB; bigger pictures go through its file storage instead. */
const DIRECT_LIMIT = 3.8 * 1024 * 1024;
const LECTOR = {
  regular: 'https://framerusercontent.com/assets/vVIFTY2PuwIapN7qdnad4UmbNg.woff2',
};

// ── Opening the picker ──────────────────────────────────────────────────────

chrome.action.onClicked.addListener(async (tab) => {
  // On the library itself there's nothing to save, so the button goes to Review.
  if (tab.url?.startsWith(`${LIBRARY}/`)) return chrome.tabs.update(tab.id, { url: `${LIBRARY}/review` });
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['picker.js'] });
  } catch {
    // Chrome's own pages, its web store and PDFs can't be reached by any extension.
    await chrome.action.setTitle({ tabId: tab.id, title: 'Chrome doesn’t let extensions work on this page' });
    await chrome.action.setBadgeText({ tabId: tab.id, text: '–' });
    setTimeout(() => chrome.action.setBadgeText({ tabId: tab.id, text: '' }).catch(() => {}), 2500);
  }
});

// ── Screenshots ─────────────────────────────────────────────────────────────

/** Taken but not sent yet, by id. */
const shots = new Map();
let lastShot = 0;

/** The visible page as a PNG. Chrome allows two a second, so a quick second one waits its turn. */
async function capture(windowId) {
  for (let tries = 0; ; tries++) {
    const wait = lastShot + 520 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastShot = Date.now();
    try {
      return await (await fetch(await chrome.tabs.captureVisibleTab(windowId, { format: 'png' }))).blob();
    } catch (e) {
      if (tries >= 2 || !/MAX_CAPTURE/.test(String(e))) throw e;
    }
  }
}

/** Cut out `rect` (in the page's own pixels), at the screen's full sharpness. */
async function crop(png, rect, pageWidth) {
  const full = await createImageBitmap(png);
  const k = full.width / pageWidth;
  const x = Math.max(0, Math.round(rect.x * k));
  const y = Math.max(0, Math.round(rect.y * k));
  const w = Math.min(full.width - x, Math.round(rect.width * k));
  const h = Math.min(full.height - y, Math.round(rect.height * k));
  if (w < 1 || h < 1) return png;
  const canvas = new OffscreenCanvas(w, h);
  canvas.getContext('2d').drawImage(full, x, y, w, h, 0, 0, w, h);
  full.close();
  return canvas.convertToBlob({ type: 'image/png' });
}

/** The same picture in fewer bytes: WebP at quality 1 is lossless in Chrome. */
async function repack(blob) {
  const bmp = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(bmp.width, bmp.height);
  canvas.getContext('2d').drawImage(bmp, 0, 0);
  bmp.close();
  return canvas.convertToBlob({ type: 'image/webp', quality: 1 });
}

// ── Sending ─────────────────────────────────────────────────────────────────

/** Through Vercel's file storage, with a one-off pass from the library. */
async function uploadLarge(blob) {
  const pathname = `capture.${blob.type.split('/')[1].replace('svg+xml', 'svg')}`;
  const res = await fetch(`${LIBRARY}/api/ingest/blob`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'blob.generate-client-token', payload: { pathname, clientPayload: null, multipart: false } }),
  });
  if (res.status === 401) return { status: 401 };
  if (!res.ok) throw new Error('No room for a picture this big');
  const { clientToken } = await res.json();
  return { url: (await put(pathname, blob, { access: 'private', token: clientToken, contentType: blob.type })).url };
}

/** → { state: 'saved' | 'signin' | 'refused' | 'waiting', message? } */
async function deliver(item) {
  try {
    const form = new FormData();
    const payload = { ...item.payload, id: item.id };
    // A link has none: the library copies the page's preview image itself.
    let picture = item.picture;
    if (picture?.size > DIRECT_LIMIT && picture.type === 'image/png') {
      const smaller = await repack(picture);
      if (smaller.size < picture.size) picture = smaller;
    }
    if (picture?.size > DIRECT_LIMIT) {
      const up = await uploadLarge(picture);
      if (up.status === 401) return { state: 'signin' };
      payload.blobUrl = up.url;
    } else if (picture) form.set('picture', new File([picture], 'capture', { type: picture.type }));
    form.set('payload', JSON.stringify(payload));

    const res = await fetch(`${LIBRARY}/api/captures`, { method: 'POST', credentials: 'include', body: form });
    if (res.ok) return { state: 'saved', count: (await res.json()).count };
    if (res.status === 401) return { state: 'signin' };
    // Only the library's own "no" is final. Anything else (offline, paused, a bad deploy) keeps it for next time.
    if (res.status === 400 || res.status === 422) {
      const { error } = await res.json().catch(() => ({}));
      if (error) return { state: 'refused', message: error };
    }
    return { state: 'waiting' };
  } catch {
    return { state: 'waiting' };
  }
}

let queue = Promise.resolve();

/** Send everything waiting, one at a time. Returns how each one went, by id. */
function flush() {
  const job = queue.then(async () => {
    const results = {};
    let signedOut = false;
    for (const item of await waiting()) {
      const r = signedOut ? { state: 'signin' } : await deliver(item);
      results[item.id] = r;
      if (r.state === 'signin') signedOut = true;
      if (r.state === 'saved' || r.state === 'refused') await drop(item.id);
    }
    const left = (await waiting()).length;
    await chrome.action.setBadgeText({ text: left ? String(left) : '' });
    await chrome.action.setBadgeBackgroundColor({ color: '#3F3F3F' });
    await chrome.action.setBadgeTextColor({ color: '#F8F8F8' });
    await chrome.action.setTitle({ title: left ? `Save to Library (${left} waiting to send)` : 'Save to Library' });
    return results;
  });
  queue = job.catch(() => {});
  return job;
}

chrome.runtime.onStartup.addListener(() => flush().catch(() => {}));

// ── Messages from the picker and the library's pages ────────────────────────

const toBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Lector comes from the address the library itself uses, once, and is kept after that. */
async function lector(url) {
  const cache = await caches.open('fonts');
  let res = await cache.match(url);
  if (!res) {
    res = await fetch(url);
    if (!res.ok) return null;
    await cache.put(url, res.clone());
  }
  return toBase64(await res.arrayBuffer());
}

const handlers = {
  async fonts() {
    const [grotesk, serif] = await Promise.all([
      fetch(chrome.runtime.getURL('fonts/DieGrotesk-A-Regular.woff2')).then(async (r) => toBase64(await r.arrayBuffer())),
      lector(LECTOR.regular).catch(() => null),
    ]);
    return { grotesk, serif };
  },

  /** Only looks, so the picker can put itself back on screen straight away. */
  async shoot({ rect, pageWidth }, sender) {
    const png = await capture(sender.tab.windowId);
    const id = crypto.randomUUID();
    shots.set(id, rect ? crop(png, rect, pageWidth) : Promise.resolve(png));
    return { id };
  },

  async save({ shot, payload, original }) {
    if (!looksPublic(payload.url)) return { state: 'refused', message: 'This page isn’t on the open web, so nothing from it was saved' };
    const picture = original ? await (await fetch(original)).blob() : ((await shots.get(shot)) ?? null);
    shots.delete(shot);
    if (!picture && payload.kind !== 'link') return { state: 'failed' };
    const id = crypto.randomUUID();
    await keep({ id, at: Date.now(), picture, payload: { ...payload, original: Boolean(original) } });
    return (await flush())[id] ?? { state: 'waiting' };
  },

  async flush() {
    const results = Object.values(await flush());
    return { sent: results.filter((r) => r.state === 'saved').length };
  },

  async open({ path }) {
    await chrome.tabs.create({ url: `${LIBRARY}${path}` });
    return {};
  },
};

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  const h = sender.id === chrome.runtime.id && handlers[msg?.type];
  if (!h) return;
  h(msg, sender).then(respond, (e) => {
    console.error(msg.type, e);
    respond({ state: 'failed' });
  });
  return true;
});
