import { NextRequest, NextResponse } from 'next/server';
import { accessOf, claimShare, COOKIE_DAYS, findShare, openApproved, VIEWER_COOKIE } from '@/app/lib/share';

export const runtime = 'nodejs';

/**
 * POST from the View button: claim the link for this browser (or start the time approved
 * for it), then show what's shared.
 * Only a deliberate press opens a link (a GET never does), so chat apps that fetch
 * links to build previews can't use it up.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const back = new URL(`/s/${token}`, req.url);
  // Only from the share page itself. (Its no-referrer policy makes browsers send Origin: null,
  // so go by Sec-Fetch-Site.)
  if (req.headers.get('sec-fetch-site') === 'cross-site') return new NextResponse('Forbidden', { status: 403 });

  const share = await findShare(token);
  const known = req.cookies.get(VIEWER_COOKIE)?.value;
  const res = NextResponse.redirect(back, 303);
  let secret = share ? (await claimShare(share))?.secret : undefined;
  if (share && !secret) {
    const { until, ready } = accessOf(share, known);
    if (ready && !until) {
      await openApproved(ready);
      secret = known;
    }
  }
  if (secret) {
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
