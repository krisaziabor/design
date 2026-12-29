import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/app/lib/auth/session';

/**
 * Everything in the library requires a session. The only public surfaces are
 * the sign-in page (and the pictures chosen for it; see app/lib/signin-designs.ts), the login endpoint, robots.txt (which disallows all), and
 * share links under /s/<token>: one-time links to an item or research page (each checks its own link and viewer; see
 * app/lib/share.ts), and collections, for anyone with the link while it's on (see app/lib/share-collection.ts).
 */
const PUBLIC_PATHS = new Set(['/signin', '/api/auth/login', '/robots.txt']);

function withPrivacyHeaders(res: NextResponse, pathname = '') {
  res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  // Other sites never learn where a visit came from. YouTube's player asks for the site's address on its own iframe.
  res.headers.set('Referrer-Policy', 'no-referrer');
  // The detail view embeds the library's own PDFs; nothing else may be framed, even by us.
  const ownPdf = /^(\/s\/[^/]+)?\/media\/files\/[^/]+\.pdf$/.test(pathname);
  res.headers.set('X-Frame-Options', ownPdf ? 'SAMEORIGIN' : 'DENY');
  res.headers.set('X-Content-Type-Options', 'nosniff');
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  if (pathname.startsWith('/s/')) {
    const res = NextResponse.next();
    // Media sets its own: a one-time link's is never kept, a collection's is for a few minutes.
    if (!/^\/s\/[^/]+\/media\//.test(pathname)) res.headers.set('Cache-Control', 'private, no-store');
    return withPrivacyHeaders(res, pathname);
  }

  if (pathname.startsWith('/signin/media/')) return withPrivacyHeaders(NextResponse.next());

  if (PUBLIC_PATHS.has(pathname)) {
    // Already signed in? Skip the sign-in page, unless you came to see how it looks.
    if (session && pathname === '/signin' && !req.nextUrl.searchParams.has('preview')) {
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
  // The icon is a plain square, and the picture for pasted links holds only designs the sign-in page already shows.
  matcher: ['/((?!_next/static|_next/image|_vercel|favicon.ico|icon.png|apple-icon.png|opengraph-image.jpg).*)'],
};
