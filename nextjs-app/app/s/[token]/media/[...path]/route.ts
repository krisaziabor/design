import { NextRequest, NextResponse } from 'next/server';
import { ASSET_FILE_RE, proxyAsset } from '@/app/lib/media-proxy';
import { allowedFiles, canView, findShare, sharedItem, VIEWER_COOKIE, type ShareDoc } from '@/app/lib/share';
import { collectionServes } from '@/app/lib/share-collection';
import { researchFiles, sharedResearch } from '@/app/lib/share-research';

export const runtime = 'nodejs';

/** Whether what's shared includes this file. Read fresh each time, so anything taken out stops at once. */
async function serves(share: ShareDoc, kind: 'images' | 'files', file: string) {
  if (share.briefId) {
    const research = kind === 'images' ? await sharedResearch(share.briefId, share.withBrief) : null;
    return Boolean(research && researchFiles(research).has(file));
  }
  const item = share.itemId ? await sharedItem(share.itemId) : null;
  return Boolean(item && allowedFiles(item)[kind].has(file));
}

const notFound = () => new NextResponse('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

/**
 * The shared item's, research page's or collection's own pictures and files, and nothing else.
 * A one-time link serves the browser that claimed it; a collection's serves anyone who has it.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string; path: string[] }> }) {
  const { token, path } = await params;
  const [kind, file] = path;
  if (path.length !== 2 || (kind !== 'images' && kind !== 'files') || !ASSET_FILE_RE.test(file ?? '')) return notFound();
  const collection = await collectionServes(token, kind, file);
  if (!collection) {
    const share = await findShare(token);
    if (!share || !canView(share, req.cookies.get(VIEWER_COOKIE)?.value) || !(await serves(share, kind, file))) return notFound();
  }
  // Only sizing and format reach Sanity's image pipeline from a share.
  const q = new URLSearchParams();
  for (const k of ['w', 'h', 'fit', 'auto', 'q', 'fm']) {
    const v = req.nextUrl.searchParams.get(k);
    if (v && /^[a-z0-9]{1,8}$/i.test(v)) q.set(k, v);
  }
  const search = kind === 'images' && q.size ? `?${q}` : '';
  // A collection is a page of pictures: kept briefly, so going back to it is quick and turning the link off is still soon felt.
  return proxyAsset(kind, file, search, req.headers.get('range'), collection ? 'private, max-age=300' : 'private, no-store');
}
