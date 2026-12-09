import { NextRequest, NextResponse } from 'next/server';
import { claimShare, findShare, VIEW_HOURS, VIEWER_COOKIE } from '@/app/lib/share';

export const runtime = 'nodejs';

/**
 * POST from the View button: claim the link for this browser, then show the item.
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
  const claim = share ? await claimShare(share) : null;
  const res = NextResponse.redirect(back, 303);
  if (claim) {
    res.cookies.set(VIEWER_COOKIE, claim.secret, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: `/s/${token}`,
      maxAge: VIEW_HOURS * 3600,
    });
  }
  return res;
}
