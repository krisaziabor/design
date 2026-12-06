import { NextRequest, NextResponse } from 'next/server';
import { client } from '@/sanity/lib/client';
import { clientNoCdn } from '@/sanity/lib/client-no-cdn';
import { getSession } from '@/app/lib/auth/server';
import { rewriteAssetUrls } from '@/sanity/lib/media';

export const dynamic = 'force-dynamic';

/**
 * Authenticated GROQ read proxy. Client components call this instead of Sanity
 * directly, so the dataset can be private and the read token never reaches the browser.
 * Read-only: GROQ queries cannot mutate data.
 */
export async function POST(req: NextRequest) {
  if (!(await getSession())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  let body: { query?: unknown; params?: unknown; fresh?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const { query, params, fresh } = body;
  if (typeof query !== 'string' || query.length === 0 || query.length > 10_000) {
    return NextResponse.json({ error: 'Invalid query' }, { status: 400 });
  }
  const safeParams = params && typeof params === 'object' && !Array.isArray(params) ? (params as Record<string, unknown>) : {};
  try {
    const result = await (fresh ? clientNoCdn : client).fetch(query, safeParams, { stega: false });
    return NextResponse.json({ result: rewriteAssetUrls(result) }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
