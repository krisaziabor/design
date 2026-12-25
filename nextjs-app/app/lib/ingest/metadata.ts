import 'server-only';
import { assertPublicUrl, safeFetch } from './safe-fetch';
import { handleFromProfileUrl, type Creator } from '@/app/lib/creator';
import type { IngestVisual } from './visuals';

/**
 * URL → metadata for the Add flow. A lean, serverless-friendly port of the
 * cpar-thesis pipeline: oEmbed/known APIs for X, YouTube, Vimeo and TikTok, Open Graph
 * for everything else, and direct image links taken as the image itself.
 */

export type IngestSource = 'x' | 'youtube' | 'vimeo' | 'tiktok' | 'image' | 'web';

export type IngestMetadata = {
  url: string;
  host: string;
  source: IngestSource;
  title: string;
  description: string | null;
  siteName: string | null;
  author: string | null;
  /** Who made it, as far as the source says. */
  creator: Creator | null;
  /** Best still image (OG image, post photo, video poster). */
  imageUrl: string | null;
  /** Direct video file, when the source exposes one (X posts). */
  videoUrl: string | null;
  /**
   * Every visual in the post, in order: a post with four images lists four. Each is saved
   * as its own item. Empty for a post that is only text. `imageUrl`/`videoUrl` are the first.
   */
  media: IngestVisual[];
  /** The post's media couldn't be seen (read through oEmbed), so it may not be text-only. */
  unread?: boolean;
};

export type { IngestVisual } from './visuals';

/** What each source reader returns; `media` defaults to the one preview it found. */
type RawMetadata = Omit<IngestMetadata, 'media' | 'unread'> & Partial<Pick<IngestMetadata, 'media' | 'unread'>>;

/** The single visual a non-post page has (its preview picture), as a list. */
const one = (imageUrl: string | null, videoUrl: string | null = null): IngestVisual[] =>
  imageUrl || videoUrl ? [{ imageUrl, videoUrl }] : [];

const HTML_MAX = 3 * 1024 * 1024;

/** The site turned the read away (a bot check, or no entry without signing in). Its message is shown as is. */
export class ReadBlockedError extends Error {}
const JSON_MAX = 1024 * 1024;
/** The biggest video that's copied into the library. */
export const MAX_REMOTE_VIDEO = 120 * 1024 * 1024;

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function classify(url: URL): IngestSource {
  const h = url.hostname.replace(/^www\.|^mobile\./, '');
  if ((h === 'x.com' || h === 'twitter.com') && /\/status\/\d+/.test(url.pathname)) return 'x';
  if (h === 'youtube.com' || h === 'youtu.be' || h === 'm.youtube.com') return 'youtube';
  if (h === 'vimeo.com' || h === 'player.vimeo.com') return 'vimeo';
  if ((h === 'tiktok.com' || h === 'vm.tiktok.com') && /\/video\/\d+|^\/\w+\/?$/.test(url.pathname)) return 'tiktok';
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

/** "Page — Site" → "Page": keeps a page's title readable by dropping a trailing site name. */
export function tidyTitle(title: string, siteName: string | null) {
  const t = title.trim();
  const short = siteName && t.endsWith(siteName) && t.length > siteName.length + 3 ? t.slice(0, -siteName.length).replace(/[\s|·—–-]+$/, '').trim() : t;
  return truncate(short, 120);
}

/** X serves a downscaled image unless asked for the original. */
export function twimgOriginal(url: string | null | undefined) {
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

type FxVideo = { url: string; duration?: number; formats?: { url: string; bitrate?: number; container?: string; codec?: string }[] };

/** A file's size without downloading it; null when the server doesn't say. */
async function sizeOf(url: string) {
  try {
    const res = await fetch(await assertPublicUrl(url), { method: 'HEAD', signal: AbortSignal.timeout(5000) });
    return res.ok ? Number(res.headers.get('content-length')) || null : null;
  } catch {
    return null;
  }
}

/**
 * The best copy of an X video that's small enough to save. X keeps several sizes, and the
 * biggest of a long one can be close to a gigabyte. Bitrates overstate, so real sizes are
 * checked whenever the estimate is too big or missing. When nothing fits, it's the biggest,
 * and saving says the video was left behind. `reducedTo` is set when a sharper copy was passed over.
 */
async function videoThatFits(v: FxVideo): Promise<{ videoUrl: string; reducedTo: number | null }> {
  const copies = (v.formats ?? []).filter((f) => f.container === 'mp4' && f.codec !== 'hevc' && f.bitrate).sort((a, b) => b.bitrate! - a.bitrate!);
  const pick = (url: string) => {
    // X puts each copy's size in its address: …/1440x720/….mp4
    const size = url.match(/\/(\d+)x(\d+)\//);
    return { videoUrl: url, reducedTo: url !== copies[0].url && size ? Math.min(Number(size[1]), Number(size[2])) : null };
  };
  for (const c of copies) {
    const guess = v.duration ? (c.bitrate! * v.duration) / 8 : Infinity;
    if (guess <= MAX_REMOTE_VIDEO) return pick(c.url);
    const size = await sizeOf(c.url);
    if (size && size <= MAX_REMOTE_VIDEO) return pick(c.url);
  }
  return { videoUrl: v.url, reducedTo: null };
}

type FxPost = {
  url?: string;
  text?: string;
  author?: { name?: string; screen_name?: string };
  media?: {
    photos?: { url: string }[];
    videos?: (FxVideo & { thumbnail_url?: string })[];
    all?: (FxVideo & { type: string; thumbnail_url?: string })[];
  };
  /** The post this one quotes; often where the video actually lives. */
  quote?: FxPost;
};
type FxTweet = { tweet?: FxPost };

const xCreator = (a: FxPost['author']): Creator | null =>
  a?.name || a?.screen_name
    ? { name: a.name ?? null, handle: a.screen_name ? `@${a.screen_name}` : null, url: a.screen_name ? `https://x.com/${a.screen_name}` : null }
    : null;

async function fromX(url: URL): Promise<RawMetadata> {
  const m = url.pathname.match(/^\/([^/]+)\/status\/(\d+)/);
  const canonical = m ? `https://x.com/${m[1]}/status/${m[2]}` : url.toString();
  const fx = m ? await getJson<FxTweet>(`https://api.fxtwitter.com/${m[1]}/status/${m[2]}`) : null;
  const t = fx?.tweet;
  if (t) {
    // A quote post with no media of its own: the media, and its maker, are in the quoted post.
    const own = Boolean(t.media?.videos?.length || t.media?.photos?.length);
    const from = !own && (t.quote?.media?.videos?.length || t.quote?.media?.photos?.length) ? t.quote! : t;
    // Every photo, video and GIF in the order the post shows them.
    const all: IngestVisual[] = from.media?.all?.length
      ? await Promise.all(
          from.media.all
            .filter((x) => x.url)
            .map(async (x) =>
              x.type === 'photo'
                ? { imageUrl: twimgOriginal(x.url), videoUrl: null }
                : { imageUrl: twimgOriginal(x.thumbnail_url), ...(await videoThatFits(x)) },
            ),
        )
      : [
          ...(from.media?.photos ?? []).map((x) => ({ imageUrl: twimgOriginal(x.url), videoUrl: null })),
          ...(await Promise.all((from.media?.videos ?? []).map(async (x) => ({ imageUrl: twimgOriginal(x.thumbnail_url), ...(await videoThatFits(x)) })))),
        ];
    const first = all[0] ?? { imageUrl: null, videoUrl: null };
    const creator = xCreator(from.author);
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
      creator,
      imageUrl: first.imageUrl,
      videoUrl: first.videoUrl,
      media: all,
    };
  }
  // Fallback: oEmbed gives text and author but no media.
  const o = await getJson<{ author_name?: string; author_url?: string; html?: string }>(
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
    creator: o?.author_name || o?.author_url ? oembedCreator(o.author_name, o.author_url) : m ? { name: null, handle: `@${m[1]}`, url: `https://x.com/${m[1]}` } : null,
    imageUrl: null,
    videoUrl: null,
    // oEmbed can't see the media, so a post read this way isn't known to be text-only.
    media: [],
    unread: true,
  };
}

function oembedCreator(name?: string, url?: string): Creator | null {
  if (!name && !url) return null;
  const href = url && /^https?:\/\//.test(url) ? url : null;
  return { name: name || null, handle: href ? handleFromProfileUrl(href) : null, url: href };
}

// ─── YouTube / Vimeo ────────────────────────────────────────────────────────

function youTubeId(url: URL) {
  if (url.hostname.endsWith('youtu.be')) return url.pathname.slice(1).split('/')[0] || null;
  return url.searchParams.get('v') || url.pathname.match(/\/(?:shorts|embed|live)\/([\w-]{6,})/)?.[1] || null;
}

async function fromYouTube(url: URL): Promise<RawMetadata> {
  const id = youTubeId(url);
  const canonical = id ? `https://www.youtube.com/watch?v=${id}` : url.toString();
  const o = await getJson<{ title?: string; author_name?: string; author_url?: string; thumbnail_url?: string }>(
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
    creator: oembedCreator(o?.author_name, o?.author_url),
    // The oEmbed cover is 480×360; the max-res one is 1280×720 when the video has it.
    imageUrl: id ? `https://i.ytimg.com/vi/${id}/maxresdefault.jpg` : o?.thumbnail_url ?? null,
    videoUrl: null,
  };
}

async function fromVimeo(url: URL): Promise<RawMetadata> {
  const o = await getJson<{ title?: string; author_name?: string; author_url?: string; thumbnail_url?: string; description?: string }>(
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
    creator: oembedCreator(o?.author_name, o?.author_url),
    imageUrl: o?.thumbnail_url ?? null,
    videoUrl: null,
  };
}

async function fromTikTok(url: URL): Promise<RawMetadata> {
  const o = await getJson<{ title?: string; author_name?: string; author_url?: string; author_unique_id?: string; thumbnail_url?: string }>(
    `https://www.tiktok.com/oembed?url=${encodeURIComponent(url.toString())}`,
  );
  // Some videos come back without author fields; the link itself usually names the account.
  const fromPath = url.pathname.match(/^\/@([\w.]{1,30})\//)?.[1] ?? o?.author_unique_id ?? null;
  const creator =
    oembedCreator(o?.author_name, o?.author_url) ??
    (fromPath ? { name: null, handle: `@${fromPath}`, url: `https://www.tiktok.com/@${fromPath}` } : null);
  if (creator && !creator.handle && fromPath) creator.handle = `@${fromPath}`;
  return {
    url: url.toString(),
    host: 'tiktok.com',
    source: 'tiktok',
    title: o?.title ? truncate(o.title, 90) : 'TikTok video',
    description: o?.title || null,
    siteName: 'TikTok',
    author: o?.author_name ?? null,
    creator,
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

async function fromWeb(url: URL): Promise<RawMetadata> {
  const res = await safeFetch(url.toString(), {
    maxBytes: HTML_MAX,
    accept: 'text/html,application/xhtml+xml,image/*;q=0.8,*/*;q=0.5',
  });
  if (res.status === 401 || res.status === 403 || res.status === 429 || res.status === 503) {
    throw new ReadBlockedError(`${hostOf(url.toString())} only lets browsers in, so there’s no title or picture. You can still file it, and add a screenshot.`);
  }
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
      creator: null,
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
  const title = tidyTitle(tags.get('og:title', 'twitter:title') ?? tags.title ?? hostOf(finalUrl), siteName);
  // Author meta is sometimes a profile URL; twitter:creator is the author's @handle.
  const authorMeta = tags.get('author', 'article:author', 'dc.creator');
  const authorUrl = authorMeta && /^https?:\/\//.test(authorMeta) ? authorMeta : null;
  const authorName = authorMeta && !authorUrl ? truncate(authorMeta, 120) : null;
  let xHandle = tags.get('twitter:creator');
  if (xHandle && !/^@\w{1,15}$/.test(xHandle)) xHandle = null;
  // "Title by Name" on Dribbble and Behance pages.
  const byLine = /dribbble\.com$|behance\.net$/.test(hostOf(finalUrl)) ? title.match(/\sby\s(.{2,60})$/)?.[1] ?? null : null;
  const creator: Creator | null =
    authorName || authorUrl || xHandle || byLine
      ? {
          name: authorName ?? byLine,
          handle: xHandle ?? (authorUrl ? handleFromProfileUrl(authorUrl) : null),
          url: authorUrl ?? (xHandle ? `https://x.com/${xHandle.slice(1)}` : null),
        }
      : null;
  return {
    url: abs(tags.get('og:url')) ?? finalUrl,
    host: hostOf(finalUrl),
    source: 'web',
    title,
    description: tags.get('og:description', 'twitter:description', 'description'),
    siteName,
    author: authorName ?? byLine ?? xHandle,
    creator,
    imageUrl: abs(tags.get('og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src')),
    videoUrl: null,
  };
}

async function read(url: URL): Promise<RawMetadata> {
  switch (classify(url)) {
    case 'x':
      return fromX(url);
    case 'youtube':
      return fromYouTube(url);
    case 'vimeo':
      return fromVimeo(url);
    case 'tiktok':
      return fromTikTok(url);
    default:
      return fromWeb(url);
  }
}

export async function fetchMetadata(raw: string): Promise<IngestMetadata> {
  const m = await read(new URL(raw));
  return { ...m, media: m.media ?? one(m.imageUrl, m.videoUrl) };
}

/** Download a remote image or video for saving or for Claude. Returns null when it can't be fetched. */
export async function fetchMedia(
  url: string,
  kind: 'image' | 'video',
  maxBytes: number,
): Promise<{ buffer: Buffer; contentType: string } | null> {
  try {
    const res = await safeFetch(url, { maxBytes, accept: kind === 'image' ? 'image/*' : 'video/*', timeoutMs: kind === 'video' ? 70_000 : 30_000 });
    if (res.status !== 200 || !res.contentType.startsWith(`${kind}/`)) return null;
    return { buffer: res.body, contentType: res.contentType.split(';')[0] };
  } catch {
    return null;
  }
}
