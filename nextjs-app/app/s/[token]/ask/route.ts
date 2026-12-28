import { NextRequest, NextResponse } from 'next/server';
import { askForAccess, COOKIE_DAYS, findShare, newSecret, VIEWER_COOKIE } from '@/app/lib/share';

export const runtime = 'nodejs';

const line = (v: FormDataEntryValue | null | undefined, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/**
 * POST { name, note? } from the share page: ask to see it for longer, or again. The request
 * belongs to this browser, which is the only one approving it lets in.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // Only from the share page itself (see ../open).
  if (req.headers.get('sec-fetch-site') === 'cross-site') return new NextResponse('Forbidden', { status: 403 });
  const form = await req.formData().catch(() => null);
  const name = line(form?.get('name'), 80).replace(/\s+/g, ' ');
  const share = name ? await findShare(token) : null;
  const secret = req.cookies.get(VIEWER_COOKIE)?.value ?? newSecret();
  const asked = share ? await askForAccess(share, secret, name, line(form?.get('note'), 500) || null) : false;

  const res = NextResponse.redirect(new URL(`/s/${token}#access`, req.url), 303);
  if (asked) {
    res.cookies.set(VIEWER_COOKIE, secret, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: `/s/${token}`,
      maxAge: COOKIE_DAYS * 86400,
    });
  }
  return res;
}
