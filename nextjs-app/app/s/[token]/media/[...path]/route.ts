import { NextRequest, NextResponse } from 'next/server';
import { ASSET_FILE_RE, proxyAsset } from '@/app/lib/media-proxy';
import { allowedFiles, canView, findShare, sharedItem, VIEWER_COOKIE, type ShareDoc } from '@/app/lib/share';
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

/** The shared item's or research page's own pictures and files, and nothing else, for the browser that claimed the link. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string; path: string[] }> }) {
  const { token, path } = await params;
  const [kind, file] = path;
  if (path.length !== 2 || (kind !== 'images' && kind !== 'files') || !ASSET_FILE_RE.test(file ?? '')) {
    return new NextResponse('Not found', { status: 404 });
  }
  const share = await findShare(token);
  if (!share || !canView(share, req.cookies.get(VIEWER_COOKIE)?.value)) return new NextResponse('Not found', { status: 404 });
  if (!(await serves(share, kind, file))) return new NextResponse('Not found', { status: 404 });
  // Only sizing and format reach Sanity's image pipeline from a share.
  const q = new URLSearchParams();
  for (const k of ['w', 'h', 'fit', 'auto', 'q', 'fm']) {
    const v = req.nextUrl.searchParams.get(k);
    if (v && /^[a-z0-9]{1,8}$/i.test(v)) q.set(k, v);
  }
  const search = kind === 'images' && q.size ? `?${q}` : '';
  return proxyAsset(kind, file, search, req.headers.get('range'), 'private, no-store');
}
