import { NextRequest, NextResponse } from 'next/server';
import { getAccount } from '@/app/lib/auth/server';
import { getDummyHash, verifyPassword } from '@/app/lib/auth/password';
import { verifyTotp } from '@/app/lib/auth/totp';
import { SESSION_COOKIE, sessionCookieOptions, signSession } from '@/app/lib/auth/session';
import { safeNextPath } from '@/app/lib/auth/safeNext';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Best-effort brute-force throttle. State lives per server instance, so on
 * serverless it is a speed bump rather than a guarantee; scrypt cost, a strong
 * password and the TOTP second factor do the real work.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 8;
const failures = new Map<string, { count: number; first: number }>();

function clientKey(req: NextRequest) {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
}

function isLocked(key: string) {
  const entry = failures.get(key);
  if (!entry) return false;
  if (Date.now() - entry.first > WINDOW_MS) {
    failures.delete(key);
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

function recordFailure(key: string) {
  const entry = failures.get(key);
  if (!entry || Date.now() - entry.first > WINDOW_MS) failures.set(key, { count: 1, first: Date.now() });
  else entry.count++;
}

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const email = String(form?.get('email') ?? '').trim().toLowerCase();
  const password = String(form?.get('password') ?? '');
  const code = String(form?.get('code') ?? '');
  const next = safeNextPath(String(form?.get('next') ?? '/'));
  const back = (error: string) =>
    NextResponse.redirect(
      new URL(`/signin?error=${error}${next !== '/' ? `&next=${encodeURIComponent(next)}` : ''}`, req.url),
      303,
    );

  const key = clientKey(req);
  if (isLocked(key)) return back('locked');

  const account = getAccount();
  if (!account) return back('config');

  const emailOk = email === account.email;
  // Always run the scrypt check so timing doesn't reveal whether the email matched.
  const passwordOk = await verifyPassword(password, emailOk ? account.passwordHash : await getDummyHash());
  // Only check (and consume) the one-time code once email and password are right,
  // so failed guesses can't burn a valid code.
  const ok = emailOk && passwordOk && password.length > 0 && verifyTotp(code, account.totpSecret);

  if (!ok) {
    recordFailure(key);
    return back('invalid');
  }

  failures.delete(key);
  const res = NextResponse.redirect(new URL(next, req.url), 303);
  res.cookies.set(SESSION_COOKIE, await signSession(account.email), sessionCookieOptions());
  return res;
}
