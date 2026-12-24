import { NextRequest, NextResponse } from 'next/server';
import { proxyAsset } from '@/app/lib/media-proxy';
import { getSigninDesigns } from '@/app/lib/signin-designs';
import { SIGNIN_WIDTHS } from '@/app/signin/widths';

export const runtime = 'nodejs';

/** Public: a screen-sized copy of a design chosen for the sign-in page, or its video, and nothing else in the library. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const designs = await getSigninDesigns();
  if (designs.some((d) => d.video === file)) return proxyAsset('files', file, '', req.headers.get('range'), 'private, max-age=300');
  if (!designs.some((d) => d.file === file)) return new NextResponse('Not found', { status: 404 });
  // Only the sizes the page uses, so the original picture never leaves. Kept briefly, so a design taken down is gone soon.
  const asked = Number(req.nextUrl.searchParams.get('w'));
  const w = SIGNIN_WIDTHS.find((x) => x === asked) ?? SIGNIN_WIDTHS[0];
  return proxyAsset('images', file, `?w=${w}&fit=max&auto=format&q=90`, null, 'private, max-age=300');
}
