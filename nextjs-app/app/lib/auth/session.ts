/**
 * Signed session tokens using Web Crypto HMAC-SHA256.
 * Runs in both the Edge runtime (middleware) and Node (route handlers),
 * so it deliberately avoids any Node-only imports.
 *
 * Token format: base64url(JSON payload) + "." + base64url(HMAC signature)
 */

export const SESSION_COOKIE = 'lib_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

export type SessionPayload = {
  /** The account that signed in (email, lowercased). */
  sub: string;
  /** Issued-at, seconds since epoch. */
  iat: number;
  /** Expiry, seconds since epoch. */
  exp: number;
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

type KeyPurpose = 'session' | 'mfa';
const cachedKeys = new Map<KeyPurpose, { secret: string; key: CryptoKey }>();

/**
 * One HMAC key per purpose, derived from AUTH_SECRET. Keeping them separate means a
 * half-way "password OK" ticket can never verify as a session, and vice versa.
 */
async function getKey(purpose: KeyPurpose = 'session'): Promise<CryptoKey> {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('AUTH_SECRET must be set and at least 32 characters long');
  }
  const cached = cachedKeys.get(purpose);
  if (cached?.secret === secret) return cached.key;
  // The session key stays exactly AUTH_SECRET so existing sessions remain valid.
  const material = purpose === 'session' ? secret : `${secret}\u0000${purpose}`;
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(material),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
  cachedKeys.set(purpose, { secret, key });
  return key;
}

async function signToken(payload: SessionPayload, purpose: KeyPurpose): Promise<string> {
  const body = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign('HMAC', await getKey(purpose), encoder.encode(body));
  return `${body}.${base64UrlEncode(new Uint8Array(sig))}`;
}

async function verifyToken(token: string | undefined | null, purpose: KeyPurpose): Promise<SessionPayload | null> {
  if (!token) return null;
  const dot = token.indexOf('.');
  if (dot <= 0 || dot !== token.lastIndexOf('.')) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  try {
    // crypto.subtle.verify is constant-time with respect to the signature.
    const ok = await crypto.subtle.verify('HMAC', await getKey(purpose), base64UrlDecode(sig), encoder.encode(body));
    if (!ok) return null;
    const payload = JSON.parse(decoder.decode(base64UrlDecode(body))) as SessionPayload;
    if (typeof payload.sub !== 'string' || typeof payload.exp !== 'number') return null;
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
    // Reject if the configured account email has since changed.
    if (payload.sub !== allowedEmail()) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function signSession(sub: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return signToken({ sub, iat: now, exp: now + SESSION_TTL_SECONDS }, 'session');
}

export function verifySession(token: string | undefined | null): Promise<SessionPayload | null> {
  return verifyToken(token, 'session');
}

/**
 * Two-step sign-in: after email + password check out, a short-lived ticket (its own
 * cookie and key) lets the browser move on to the authenticator code step.
 */
export const MFA_COOKIE = 'lib_mfa';
export const MFA_TTL_SECONDS = 5 * 60;

export async function signMfaTicket(sub: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return signToken({ sub, iat: now, exp: now + MFA_TTL_SECONDS }, 'mfa');
}

export function verifyMfaTicket(token: string | undefined | null): Promise<SessionPayload | null> {
  return verifyToken(token, 'mfa');
}

export function mfaCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/',
    maxAge: MFA_TTL_SECONDS,
  };
}

/** The single account allowed to sign in, from AUTH_EMAIL. Edge-safe. */
export function allowedEmail(): string | null {
  const email = process.env.AUTH_EMAIL?.trim().toLowerCase();
  return email ? email : null;
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  };
}
