import 'server-only';

/**
 * A small Are.na API (v3) client for research searches. Reads only, with a Premium
 * account's personal access token (ARENA_ACCESS_TOKEN): search needs Premium.
 * Are.na asks API users not to crawl or harvest, so each research search makes a
 * dozen or so requests (one search, a few channel lookups), nothing more.
 */

const BASE = 'https://api.are.na/v3';
const USER_AGENT = 'DesignLibrary/1.0 (private research tool)';

export type ArenaImageVersion = { src: string; src_2x?: string; width?: number | null; height?: number | null };
export type ArenaBlock = {
  id: number;
  type: 'Text' | 'Image' | 'Link' | 'Attachment' | 'Embed' | string;
  base_type?: string;
  title?: string | null;
  source?: { url: string; title?: string | null } | null;
  image?: {
    src?: string;
    width?: number | null;
    height?: number | null;
    aspect_ratio?: number | null;
    content_type?: string;
    small?: ArenaImageVersion;
    medium?: ArenaImageVersion;
    large?: ArenaImageVersion;
  } | null;
  user?: { name?: string; slug?: string } | null;
  visibility?: string;
  state?: string;
};
export type ArenaChannel = {
  id: number;
  type: 'Channel';
  slug: string;
  title: string;
  visibility?: string;
  state?: string;
  counts?: { blocks?: number; contents?: number };
  owner?: { slug?: string; name?: string } | null;
};
type List<T> = { data: T[]; meta?: { total_count?: number } };

export class ArenaError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

/** Every Are.na search will fail the same way until something is changed outside the site. */
export class ArenaAccessError extends ArenaError {}

export const arenaConfigured = () => Boolean(process.env.ARENA_ACCESS_TOKEN);

async function get<T>(path: string, params: Record<string, string | number>, retry = true): Promise<T> {
  const token = process.env.ARENA_ACCESS_TOKEN;
  if (!token) throw new ArenaError('Are.na is not connected (ARENA_ACCESS_TOKEN is missing)');
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const res = await fetch(`${BASE}${path}?${qs}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'User-Agent': USER_AGENT },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 429 && retry) {
    // Wait out the window once (capped), then try again.
    const reset = Number(res.headers.get('x-ratelimit-reset') ?? res.headers.get('retry-after') ?? 10);
    const waitS = reset > 1e9 ? reset - Date.now() / 1000 : reset;
    await new Promise((r) => setTimeout(r, Math.min(20, Math.max(2, waitS)) * 1000));
    return get(path, params, false);
  }
  // Trying again won't help with either of these: it takes a new token, or Premium.
  if (res.status === 401) throw new ArenaAccessError('Are.na no longer accepts the site’s access token. A new one goes in ARENA_ACCESS_TOKEN in Vercel.', 401);
  if (res.status === 403) throw new ArenaAccessError('Are.na refused the search. Its API search needs a Premium account, or a new access token.', 403);
  if (!res.ok) throw new ArenaError(`Are.na returned ${res.status}`, res.status);
  return (await res.json()) as T;
}

const isUsable = (b: ArenaBlock) =>
  (b.type === 'Image' || b.type === 'Link') && Boolean(b.image?.medium?.src || b.image?.src) && b.state !== 'failed' && b.visibility !== 'private';

/** Image and link blocks matching a query, best first. */
export async function searchBlocks(query: string, per = 40): Promise<ArenaBlock[]> {
  const out = await get<List<ArenaBlock>>('/search', { query, type: 'Image,Link', per, page: 1 });
  return (out.data ?? []).filter(isUsable);
}

/** Public channels a block has been connected to. */
export async function blockChannels(blockId: number, per = 12): Promise<ArenaChannel[]> {
  const out = await get<List<ArenaChannel>>(`/blocks/${blockId}/connections`, { per, page: 1 });
  return (out.data ?? []).filter((c) => c.type === 'Channel' && c.visibility !== 'private' && c.state !== 'deleted');
}

/** The newest image and link blocks in a channel. */
export async function channelBlocks(channelId: number, per = 48): Promise<ArenaBlock[]> {
  const out = await get<List<ArenaBlock>>(`/channels/${channelId}/contents`, { per, page: 1 });
  return (out.data ?? []).filter((b) => b.base_type === 'Block' || b.type !== 'Channel').filter(isUsable);
}

export const blockUrl = (id: number) => `https://www.are.na/block/${id}`;
export const channelUrl = (c: ArenaChannel) => (c.owner?.slug ? `https://www.are.na/${c.owner.slug}/${c.slug}` : `https://www.are.na/channel/${c.slug}`);
