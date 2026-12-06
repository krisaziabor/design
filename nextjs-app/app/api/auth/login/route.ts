import { NextRequest, NextResponse } from 'next/server';
import { getAccount } from '@/app/lib/auth/server';
import { getDummyHash, verifyPassword } from '@/app/lib/auth/password';
import { verifyTotp } from '@/app/lib/auth/totp';
import {
  MFA_COOKIE,
  SESSION_COOKIE,
  mfaCookieOptions,
  sessionCookieOptions,
  signMfaTicket,
  signSession,
  verifyMfaTicket,
} from '@/app/lib/auth/session';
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

/**
 * Two steps, one endpoint:
 *   step=password  email + password → short-lived MFA ticket cookie → back to /signin for the code
 *   step=code      ticket + authenticator code → session cookie
 *   step=restart   drop the ticket and start over
 * Failures in either step count toward the same lockout.
 */
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const step = String(form?.get('step') ?? 'password');
  const next = safeNextPath(String(form?.get('next') ?? '/'));
  const nextQs = next !== '/' ? `next=${encodeURIComponent(next)}` : '';
  const toSignin = (params: string[]) => {
    const qs = [...params, nextQs].filter(Boolean).join('&');
    return NextResponse.redirect(new URL(`/signin${qs ? `?${qs}` : ''}`, req.url), 303);
  };
  const back = (error: string, keepTicket = false) => {
    const res = toSignin([`error=${error}`]);
    if (!keepTicket) res.cookies.delete(MFA_COOKIE);
    return res;
  };

  if (step === 'restart') {
    const res = toSignin([]);
    res.cookies.delete(MFA_COOKIE);
    return res;
  }

  const key = clientKey(req);
  if (isLocked(key)) return back('locked');

  const account = getAccount();
  if (!account) return back('config');

  if (step === 'code') {
    const ticket = await verifyMfaTicket(req.cookies.get(MFA_COOKIE)?.value);
    // Ticket expired or missing: start again from the password step.
    if (!ticket) return back('expired');
    const code = String(form?.get('code') ?? '');
    if (!verifyTotp(code, account.totpSecret)) {
      recordFailure(key);
      return isLocked(key) ? back('locked') : back('code', true);
    }
    failures.delete(key);
    const res = NextResponse.redirect(new URL(next, req.url), 303);
    res.cookies.delete(MFA_COOKIE);
    res.cookies.set(SESSION_COOKIE, await signSession(account.email), sessionCookieOptions());
    return res;
  }

  const email = String(form?.get('email') ?? '').trim().toLowerCase();
  const password = String(form?.get('password') ?? '');
  const emailOk = email === account.email;
  // Always run the scrypt check so timing doesn't reveal whether the email matched.
  const passwordOk = await verifyPassword(password, emailOk ? account.passwordHash : await getDummyHash());
  if (!(emailOk && passwordOk && password.length > 0)) {
    recordFailure(key);
    return back('invalid');
  }

  const res = toSignin(['step=code']);
  res.cookies.set(MFA_COOKIE, await signMfaTicket(account.email), mfaCookieOptions());
  return res;
}
