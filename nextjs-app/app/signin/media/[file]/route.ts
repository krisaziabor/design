import { NextRequest, NextResponse } from 'next/server';
import { proxyAsset } from '@/app/lib/media-proxy';
import { getSigninDesigns } from '@/app/lib/signin-designs';

export const runtime = 'nodejs';

/** Public: a small copy of a design chosen for the sign-in page, and nothing else in the library. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!(await getSigninDesigns()).some((d) => d.file === file)) return new NextResponse('Not found', { status: 404 });
  // Always the same size, whatever was asked for, so the original never leaves. Kept briefly, so a design taken down is gone soon.
  return proxyAsset('images', file, '?w=720&fit=max&auto=format&q=80', null, 'private, max-age=300');
}
