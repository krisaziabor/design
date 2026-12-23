import { NextRequest, NextResponse } from 'next/server';
import { proxyAsset } from '@/app/lib/media-proxy';
import { getSigninDesigns, SIGNIN_WIDTHS } from '@/app/lib/signin-designs';

export const runtime = 'nodejs';

/** Public: a screen-sized copy of a design chosen for the sign-in page, and nothing else in the library. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!(await getSigninDesigns()).some((d) => d.file === file)) return new NextResponse('Not found', { status: 404 });
  // Only the sizes the page uses, so the original never leaves. Kept briefly, so a design taken down is gone soon.
  const asked = Number(req.nextUrl.searchParams.get('w'));
  const w = SIGNIN_WIDTHS.find((x) => x === asked) ?? SIGNIN_WIDTHS[0];
  return proxyAsset('images', file, `?w=${w}&fit=max&auto=format&q=90`, null, 'private, max-age=300');
}
