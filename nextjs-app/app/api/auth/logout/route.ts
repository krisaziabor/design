import { NextResponse } from 'next/server';
import { SESSION_COOKIE, sessionCookieOptions } from '@/app/lib/auth/session';

/**
 * Sign out: drop the session cookie and tell the browser to wipe everything it
 * cached for this site (images under /media are otherwise cached for a year, so
 * they'd still open from cache after sign-out).
 *
 * Returns a tiny HTML page rather than a redirect, because browsers apply
 * Clear-Site-Data reliably on a normal response; the page then moves to /signin.
 */
export async function POST() {
  const html =
    '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/signin">' +
    '<title>Signing out…</title><script>location.replace("/signin")</script>';
  const res = new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Clear-Site-Data': '"cache", "storage"',
    },
  });
  res.cookies.set(SESSION_COOKIE, '', { ...sessionCookieOptions(), maxAge: 0 });
  return res;
}
