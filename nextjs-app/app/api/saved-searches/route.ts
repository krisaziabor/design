import { NextRequest, NextResponse } from 'next/server';
import { getSession, OWNER_ID } from '@/app/lib/auth/server';
import { writeClient } from '@/sanity/lib/write-client';
import { MAX_SAVED_SEARCHES, type SavedSearch } from '@/app/lib/saved-searches';

export const runtime = 'nodejs';

const DOC_ID = `userSavedSearches-${OWNER_ID}`;
const KINDS = new Set(['image', 'video', 'link', 'pdf', 'gif', 'other']);
const SLUG_RE = /^[a-z0-9-]{1,96}$/;
const ID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const KEY_RE = /^[A-Za-z0-9_-]{1,64}$/;

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const slug = (v: unknown) => (typeof v === 'string' && SLUG_RE.test(v) ? v : null);

function read(v: unknown): SavedSearch | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const key = str(o.key, 64);
  const query = str(o.query, 300);
  const type = slug(o.type);
  const collection = slug(o.collection);
  const kind = typeof o.kind === 'string' && KINDS.has(o.kind) ? (o.kind as SavedSearch['kind']) : null;
  if (!KEY_RE.test(key) || (!query && !type && !collection && !kind)) return null;
  const picks = (Array.isArray(o.picks) ? o.picks : [])
    .map((p) => (p && typeof p === 'object' ? (p as Record<string, unknown>) : {}))
    .filter((p) => typeof p.id === 'string' && ID_RE.test(p.id))
    .slice(0, 40)
    .map((p) => ({ id: p.id as string, reason: str(p.reason, 300) }));
  const savedAt = typeof o.savedAt === 'string' && !Number.isNaN(Date.parse(o.savedAt)) ? o.savedAt : new Date().toISOString();
  return { key, name: str(o.name, 80) || query || 'Search', query, type, collection, kind, picks, savedAt };
}

async function load(): Promise<SavedSearch[]> {
  const doc = await writeClient.getDocument(DOC_ID);
  return (Array.isArray(doc?.searches) ? doc.searches : []).map(read).filter(Boolean) as SavedSearch[];
}

export async function GET() {
  if (!(await getSession())) return unauthorized();
  try {
    return NextResponse.json({ searches: await load() });
  } catch {
    return NextResponse.json({ searches: [] });
  }
}

/** POST { searches } → replaces the whole list (newest first, at most 40). */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const seen = new Set<string>();
  const searches = (Array.isArray(body.searches) ? body.searches : [])
    .map(read)
    .filter((s: SavedSearch | null): s is SavedSearch => Boolean(s) && !seen.has(s!.key) && Boolean(seen.add(s!.key)))
    .slice(0, MAX_SAVED_SEARCHES);
  try {
    await writeClient.createOrReplace({
      _id: DOC_ID,
      _type: 'userSavedSearches',
      searches: searches.map((s: SavedSearch) => ({
        _key: s.key,
        ...s,
        picks: s.picks.map((p, i) => ({ _key: `p${i}`, ...p })),
      })),
    });
  } catch (e) {
    console.error('saved searches', e);
    return NextResponse.json({ error: 'Couldn’t save' }, { status: 500 });
  }
  return NextResponse.json({ searches });
}
