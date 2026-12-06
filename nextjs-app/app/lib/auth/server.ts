import 'server-only';
import { cookies } from 'next/headers';
import { SESSION_COOKIE, allowedEmail, verifySession, type SessionPayload } from './session';

/** Owner id for per-user data (pins, etc.). There is a single account. */
export const OWNER_ID = 'owner';

/** Read and verify the session cookie in a route handler or server component. */
export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}

/** The single allowed account, from env. Null if any piece is missing. */
export function getAccount(): { email: string; passwordHash: string; totpSecret: string } | null {
  const email = allowedEmail();
  const passwordHash = process.env.AUTH_PASSWORD_HASH?.trim();
  const totpSecret = process.env.AUTH_TOTP_SECRET?.trim();
  if (!email || !passwordHash || !totpSecret) return null;
  return { email, passwordHash, totpSecret };
}
