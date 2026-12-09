import 'server-only';
import { NextResponse } from 'next/server';
import { dataset, projectId } from '@/sanity/lib/api';

export const ASSET_FILE_RE = /^[A-Za-z0-9-]+\.[A-Za-z0-9]+$/;
const PASS_HEADERS = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified'];

/**
 * Stream a Sanity image or file through this site, so the browser never sees the project
 * ID. `search` (w, h, fit, auto=format…) goes on to Sanity's image pipeline; `range` keeps
 * video seeking working.
 */
export async function proxyAsset(kind: 'images' | 'files', file: string, search: string, range: string | null, cacheControl: string) {
  const upstream = await fetch(`https://cdn.sanity.io/${kind}/${projectId}/${dataset}/${file}${search}`, {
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
  headers.set('Cache-Control', cacheControl);
  return new NextResponse(upstream.body, { status: upstream.status, headers });
}
