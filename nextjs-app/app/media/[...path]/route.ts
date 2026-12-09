import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/server';
import { ASSET_FILE_RE, proxyAsset } from '@/app/lib/media-proxy';

/**
 * Authenticated proxy for Sanity images and files.
 * The browser only ever sees /media/... URLs, so the Sanity project ID never
 * leaves the server. Accepts:
 *   /media/{images|files}/{assetFile}
 *   /media/{images|files}/p/d/{assetFile}   (shape produced by the image-url builder)
 * Query strings (w, h, fit, auto=format…) are forwarded to Sanity's image pipeline.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  if (!(await getSession())) {
    return new NextResponse('Unauthorized', { status: 401 });
  }
  const { path } = await params;
  const kind = path[0];
  const file = path.length === 2 ? path[1] : path.length === 4 ? path[3] : undefined;
  if ((kind !== 'images' && kind !== 'files') || !file || !ASSET_FILE_RE.test(file)) {
    return new NextResponse('Not found', { status: 404 });
  }
  // Sanity asset filenames are content hashes, so they never change: cache hard, but only in this browser.
  return proxyAsset(kind, file, req.nextUrl.search, req.headers.get('range'), 'private, max-age=31536000, immutable');
}
