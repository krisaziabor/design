import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/server';
import { dataset, projectId } from '@/sanity/lib/api';

/**
 * Authenticated proxy for Sanity images and files.
 * The browser only ever sees /media/... URLs, so the Sanity project ID never
 * leaves the server. Accepts:
 *   /media/{images|files}/{assetFile}
 *   /media/{images|files}/p/d/{assetFile}   (shape produced by the image-url builder)
 * Query strings (w, h, fit, auto=format…) are forwarded to Sanity's image pipeline.
 */
const FILE_RE = /^[A-Za-z0-9-]+\.[A-Za-z0-9]+$/;
const PASS_HEADERS = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified'];

export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  if (!(await getSession())) {
    return new NextResponse('Unauthorized', { status: 401 });
  }
  const { path } = await params;
  const kind = path[0];
  const file = path.length === 2 ? path[1] : path.length === 4 ? path[3] : undefined;
  if ((kind !== 'images' && kind !== 'files') || !file || !FILE_RE.test(file)) {
    return new NextResponse('Not found', { status: 404 });
  }

  const upstreamUrl = `https://cdn.sanity.io/${kind}/${projectId}/${dataset}/${file}${req.nextUrl.search}`;
  const range = req.headers.get('range');
  const upstream = await fetch(upstreamUrl, {
    headers: range ? { range } : undefined,
    cache: 'no-store',
  });

  if (!upstream.ok && upstream.status !== 206) {
    return new NextResponse(null, { status: upstream.status === 404 ? 404 : 502 });
  }

  const headers = new Headers();
  for (const h of PASS_HEADERS) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  // Sanity asset filenames are content hashes, so they never change: cache hard, but only in this browser.
  headers.set('Cache-Control', 'private, max-age=31536000, immutable');
  return new NextResponse(upstream.body, { status: upstream.status, headers });
}
