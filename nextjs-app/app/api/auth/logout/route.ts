import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, sessionCookieOptions } from '@/app/lib/auth/session';

export async function POST(req: NextRequest) {
  const res = NextResponse.redirect(new URL('/signin', req.url), 303);
  res.cookies.set(SESSION_COOKIE, '', { ...sessionCookieOptions(), maxAge: 0 });
  return res;
}
