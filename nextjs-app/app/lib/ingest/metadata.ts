import 'server-only';
import { safeFetch } from './safe-fetch';

/**
 * URL → metadata for the Add flow. A lean, serverless-friendly port of the
 * cpar-thesis pipeline: oEmbed/known APIs for X, YouTube and Vimeo, Open Graph
 * for everything else, and direct image links taken as the image itself.
 */

export type IngestSource = 'x' | 'youtube' | 'vimeo' | 'image' | 'web';

export type IngestMetadata = {
  url: string;
  host: string;
  source: IngestSource;
  title: string;
  description: string | null;
  siteName: string | null;
  author: string | null;
  /** Best still image (OG image, post photo, video poster). */
  imageUrl: string | null;
  /** Direct video file, when the source exposes one (X posts). */
  videoUrl: string | null;
};

const HTML_MAX = 3 * 1024 * 1024;
const JSON_MAX = 1024 * 1024;

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function classify(url: URL): IngestSource {
  const h = url.hostname.replace(/^www\.|^mobile\./, '');
  if ((h === 'x.com' || h === 'twitter.com') && /\/status\/\d+/.test(url.pathname)) return 'x';
  if (h === 'youtube.com' || h === 'youtu.be' || h === 'm.youtube.com') return 'youtube';
  if (h === 'vimeo.com' || h === 'player.vimeo.com') return 'vimeo';
  if (/\.(png|jpe?g|gif|webp|avif)$/i.test(url.pathname)) return 'image';
  return 'web';
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await safeFetch(url, { maxBytes: JSON_MAX, accept: 'application/json' });
    if (res.status !== 200) return null;
    return JSON.parse(res.body.toString('utf8')) as T;
  } catch {
    return null;
  }
}

function truncate(s: string, max: number) {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.5 ? cut.slice(0, space) : cut).trim()}…`;
}

/** X serves a downscaled image unless asked for the original. */
function twimgOriginal(url: string | null | undefined) {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname !== 'pbs.twimg.com') return url;
    const ext = u.pathname.match(/\.(jpe?g|png|webp)$/i)?.[1];
    if (ext) {
      u.pathname = u.pathname.replace(/\.(jpe?g|png|webp)$/i, '');
      u.searchParams.set('format', ext.toLowerCase() === 'jpeg' ? 'jpg' : ext.toLowerCase());
    }
    u.searchParams.set('name', 'orig');
    return u.toString();
  } catch {
    return url;
  }
}

/** A smaller copy to try when the best one isn't there (not every YouTube video has a max-res cover). */
export function imageFallback(url: string): string | null {
  if (/^https:\/\/i\.ytimg\.com\/vi\/[\w-]+\/maxresdefault\.jpg$/.test(url)) return url.replace('maxresdefault', 'hqdefault');
  if (url.startsWith('https://pbs.twimg.com/') && url.includes('name=orig')) return url.replace('name=orig', 'name=large');
  return null;
}

// ─── X / Twitter ────────────────────────────────────────────────────────────

type FxTweet = {
  tweet?: {
    url?: string;
    text?: string;
    author?: { name?: string; screen_name?: string };
    media?: {
      photos?: { url: string }[];
      videos?: { url: string; thumbnail_url?: string }[];
      all?: { type: string; url: string; thumbnail_url?: string }[];
    };
  };
};

async function fromX(url: URL): Promise<IngestMetadata> {
  const m = url.pathname.match(/^\/([^/]+)\/status\/(\d+)/);
  const canonical = m ? `https://x.com/${m[1]}/status/${m[2]}` : url.toString();
  const fx = m ? await getJson<FxTweet>(`https://api.fxtwitter.com/${m[1]}/status/${m[2]}`) : null;
  const t = fx?.tweet;
  if (t) {
    const video = t.media?.videos?.[0];
    const photo = t.media?.photos?.[0];
    const author = t.author?.name || (t.author?.screen_name ? `@${t.author.screen_name}` : null);
    const text = (t.text || '').replace(/https?:\/\/t\.co\/\S+/g, '').trim();
    return {
      url: canonical,
      host: 'x.com',
      source: 'x',
      title: text ? truncate(text, 90) : author ? `Post by ${author}` : 'Post on X',
      description: text || null,
      siteName: 'X',
      author,
      imageUrl: twimgOriginal(photo?.url ?? video?.thumbnail_url),
      videoUrl: video?.url ?? null,
    };
  }
  // Fallback: oEmbed gives text and author but no media.
  const o = await getJson<{ author_name?: string; html?: string }>(
    `https://publish.twitter.com/oembed?omit_script=1&url=${encodeURIComponent(canonical)}`,
  );
  const text = o?.html
    ?.replace(/<a[^>]*>pic\.twitter[^<]*<\/a>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&mdash;.*$/s, '')
    .trim();
  return {
    url: canonical,
    host: 'x.com',
    source: 'x',
    title: text ? truncate(decodeEntities(text), 90) : 'Post on X',
    description: text ? decodeEntities(text) : null,
    siteName: 'X',
    author: o?.author_name ?? null,
    imageUrl: null,
    videoUrl: null,
  };
}

// ─── YouTube / Vimeo ────────────────────────────────────────────────────────

function youTubeId(url: URL) {
  if (url.hostname.endsWith('youtu.be')) return url.pathname.slice(1).split('/')[0] || null;
  return url.searchParams.get('v') || url.pathname.match(/\/(?:shorts|embed|live)\/([\w-]{6,})/)?.[1] || null;
}

async function fromYouTube(url: URL): Promise<IngestMetadata> {
  const id = youTubeId(url);
  const canonical = id ? `https://www.youtube.com/watch?v=${id}` : url.toString();
  const o = await getJson<{ title?: string; author_name?: string; thumbnail_url?: string }>(
    `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(canonical)}`,
  );
  return {
    url: canonical,
    host: 'youtube.com',
    source: 'youtube',
    title: o?.title || 'YouTube video',
    description: null,
    siteName: 'YouTube',
    author: o?.author_name ?? null,
    // The oEmbed cover is 480×360; the max-res one is 1280×720 when the video has it.
    imageUrl: id ? `https://i.ytimg.com/vi/${id}/maxresdefault.jpg` : o?.thumbnail_url ?? null,
    videoUrl: null,
  };
}

async function fromVimeo(url: URL): Promise<IngestMetadata> {
  const o = await getJson<{ title?: string; author_name?: string; thumbnail_url?: string; description?: string }>(
    `https://vimeo.com/api/oembed.json?width=1920&url=${encodeURIComponent(url.toString())}`,
  );
  return {
    url: url.toString(),
    host: 'vimeo.com',
    source: 'vimeo',
    title: o?.title || 'Vimeo video',
    description: o?.description || null,
    siteName: 'Vimeo',
    author: o?.author_name ?? null,
    imageUrl: o?.thumbnail_url ?? null,
    videoUrl: null,
  };
}

// ─── Generic pages (Open Graph) ─────────────────────────────────────────────

function decodeEntities(str: string) {
  return str
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

function decodeHtml(body: Buffer, contentType: string) {
  const head = body.subarray(0, 48_000).toString('latin1');
  let enc =
    contentType.match(/charset=["']?([^;"'\s]+)/i)?.[1] ??
    head.match(/<meta\s+charset\s*=\s*["']?([^"'>\s/]+)/i)?.[1] ??
    'utf-8';
  enc = enc.toLowerCase();
  if (enc === 'iso-8859-1') enc = 'windows-1252';
  try {
    return new TextDecoder(enc, { fatal: false }).decode(body);
  } catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(body);
  }
}

function metaTags(html: string) {
  const head = html.slice(0, 400_000);
  const tags = new Map<string, string>();
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const key = tag.match(/\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const content = tag.match(/\bcontent\s*=\s*"([^"]*)"/i)?.[1] ?? tag.match(/\bcontent\s*=\s*'([^']*)'/i)?.[1];
    if (key && content && !tags.has(key)) tags.set(key, decodeEntities(content.trim()));
  }
  const title = head.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];
  return {
    get: (...keys: string[]) => {
      for (const k of keys) {
        const v = tags.get(k);
        if (v) return v;
      }
      return null;
    },
    title: title ? decodeEntities(title.trim()) : null,
  };
}

async function fromWeb(url: URL): Promise<IngestMetadata> {
  const res = await safeFetch(url.toString(), {
    maxBytes: HTML_MAX,
    accept: 'text/html,application/xhtml+xml,image/*;q=0.8,*/*;q=0.5',
  });
  if (res.status >= 400) throw new Error(`The page answered ${res.status}`);
  const finalUrl = res.url;

  if (res.contentType.startsWith('image/')) {
    return {
      url: finalUrl,
      host: hostOf(finalUrl),
      source: 'image',
      title: decodeURIComponent(new URL(finalUrl).pathname.split('/').pop() || hostOf(finalUrl)).replace(/\.[a-z0-9]+$/i, ''),
      description: null,
      siteName: null,
      author: null,
      imageUrl: finalUrl,
      videoUrl: null,
    };
  }

  const tags = metaTags(decodeHtml(res.body, res.contentType));
  const abs = (ref: string | null) => {
    if (!ref) return null;
    try {
      return new URL(ref, finalUrl).toString();
    } catch {
      return null;
    }
  };
  const siteName = tags.get('og:site_name', 'application-name');
  let title = tags.get('og:title', 'twitter:title') ?? tags.title ?? hostOf(finalUrl);
  // "Page — Site" → keep it readable but drop a trailing site name that duplicates siteName.
  if (siteName && title.endsWith(siteName) && title.length > siteName.length + 3) {
    title = title.slice(0, -siteName.length).replace(/[\s|·—–-]+$/, '').trim();
  }
  return {
    url: abs(tags.get('og:url')) ?? finalUrl,
    host: hostOf(finalUrl),
    source: 'web',
    title: truncate(title, 120),
    description: tags.get('og:description', 'twitter:description', 'description'),
    siteName,
    author: tags.get('author', 'article:author'),
    imageUrl: abs(tags.get('og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src')),
    videoUrl: null,
  };
}

export async function fetchMetadata(raw: string): Promise<IngestMetadata> {
  const url = new URL(raw);
  switch (classify(url)) {
    case 'x':
      return fromX(url);
    case 'youtube':
      return fromYouTube(url);
    case 'vimeo':
      return fromVimeo(url);
    default:
      return fromWeb(url);
  }
}

/** Download a remote image or video for saving or for Claude. Returns null when it can't be fetched. */
export async function fetchMedia(
  url: string,
  kind: 'image' | 'video',
  maxBytes: number,
): Promise<{ buffer: Buffer; contentType: string } | null> {
  try {
    const res = await safeFetch(url, { maxBytes, accept: kind === 'image' ? 'image/*' : 'video/*', timeoutMs: 30_000 });
    if (res.status !== 200 || !res.contentType.startsWith(`${kind}/`)) return null;
    return { buffer: res.body, contentType: res.contentType.split(';')[0] };
  } catch {
    return null;
  }
}
