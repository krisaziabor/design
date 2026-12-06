import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/app/lib/auth/session';

/**
 * Everything in the library requires a session. The only public surfaces are
 * the sign-in page, the login endpoint, and robots.txt (which disallows all).
 */
const PUBLIC_PATHS = new Set(['/signin', '/api/auth/login', '/robots.txt']);

function withPrivacyHeaders(res: NextResponse, pathname = '') {
  res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.headers.set('Referrer-Policy', 'no-referrer');
  // The detail view embeds the library's own PDFs; nothing else may be framed, even by us.
  const ownPdf = pathname.startsWith('/media/files/') && pathname.endsWith('.pdf');
  res.headers.set('X-Frame-Options', ownPdf ? 'SAMEORIGIN' : 'DENY');
  res.headers.set('X-Content-Type-Options', 'nosniff');
  return res;
}

/** Mobbin research is a local tool: its page and API exist only on localhost (next dev). */
function isLocalOnly(pathname: string) {
  return (
    process.env.NODE_ENV !== 'development' &&
    (pathname === '/mobbin' || pathname.startsWith('/mobbin/') || pathname.startsWith('/api/mobbin'))
  );
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (isLocalOnly(pathname)) {
    return withPrivacyHeaders(new NextResponse('Not found', { status: 404 }));
  }
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  if (PUBLIC_PATHS.has(pathname)) {
    // Already signed in? Skip the sign-in page.
    if (session && pathname === '/signin') {
      return withPrivacyHeaders(NextResponse.redirect(new URL('/', req.url)));
    }
    return withPrivacyHeaders(NextResponse.next());
  }

  if (session) {
    const res = NextResponse.next();
    // Signed-in pages must never be stored by shared or intermediary caches.
    // /media sets its own private, long-lived cache header (assets are immutable);
    // sign-out clears it via Clear-Site-Data.
    if (!pathname.startsWith('/media/')) {
      res.headers.set('Cache-Control', 'private, no-store');
    }
    return withPrivacyHeaders(res, pathname);
  }

  if (pathname.startsWith('/api/')) {
    return withPrivacyHeaders(NextResponse.json({ error: 'Unauthorized' }, { status: 401 }));
  }

  const url = new URL('/signin', req.url);
  if (pathname !== '/') url.searchParams.set('next', pathname + search);
  return withPrivacyHeaders(NextResponse.redirect(url));
}

export const config = {
  // Gate everything except Next's own build assets. Fonts/images under /public
  // are gated too, so nothing from the library leaks to signed-out visitors.
  matcher: ['/((?!_next/static|_next/image|_vercel|favicon.ico|icon.png|apple-icon.png).*)'],
};
