import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/server';
import { briefTitleOf, itemIdOf, itemsById } from '@/app/lib/ideas';

/**
 * GET ?page=/path → what an idea left on that page is saved with, for the capture card to
 * preview: the library item the page shows, or the Research brief.
 */
export async function GET(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const page = req.nextUrl.searchParams.get('page') ?? '';
  if (!page.startsWith('/') || page.length > 300) return NextResponse.json({ item: null, brief: null });
  const id = itemIdOf(page);
  const [items, brief] = await Promise.all([id ? itemsById([id]) : null, briefTitleOf(page).catch(() => null)]);
  return NextResponse.json(
    { item: (id && items?.get(id)) || null, brief },
    { headers: { 'Cache-Control': 'private, max-age=60' } },
  );
}
