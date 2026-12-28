import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { getSession } from '@/app/lib/auth/server';
import { getLibraryData, getResourceItems } from '@/app/lib/library';
import { isSmartSearchConfigured, smartSearch, SmartSearchRefusedError } from '@/app/lib/smart-search';

export const runtime = 'nodejs';
export const maxDuration = 60;

const ID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const MAX_IDS = 10_000;

const ids = (v: unknown) =>
  Array.isArray(v) ? new Set(v.slice(0, MAX_IDS).filter((id): id is string => typeof id === 'string' && ID_RE.test(id))) : null;

/** POST { query, scope?: ids, exclude?: ids } → { picks: [{ id, reason }] } */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!isSmartSearchConfigured()) return NextResponse.json({ error: 'Smart search isn’t set up on this server' }, { status: 503 });

  const body = await req.json().catch(() => ({}));
  const query = typeof body.query === 'string' ? body.query.trim().slice(0, 300) : '';
  if (!query) return NextResponse.json({ error: 'Type something to search for' }, { status: 400 });

  try {
    const scope = ids(body.scope);
    // Filters are the library's own, so resources only join in when there are none.
    const [library, resources] = await Promise.all([getLibraryData(), scope ? [] : getResourceItems()]);
    const data = { ...library, items: [...library.items, ...resources] };
    const picks = await smartSearch(query, data, scope, ids(body.exclude) ?? new Set());
    return NextResponse.json({ picks });
  } catch (e) {
    if (e instanceof SmartSearchRefusedError) return NextResponse.json({ error: 'Claude declined this search' }, { status: 422 });
    if (e instanceof Anthropic.APIError) {
      console.error('smart search', e.status, e.message);
      return NextResponse.json({ error: 'Claude couldn’t search right now' }, { status: 502 });
    }
    console.error('smart search', e);
    return NextResponse.json({ error: 'Smart search failed' }, { status: 500 });
  }
}
