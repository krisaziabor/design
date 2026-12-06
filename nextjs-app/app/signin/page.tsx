import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { safeNextPath } from '@/app/lib/auth/safeNext';
import { MFA_COOKIE, verifyMfaTicket } from '@/app/lib/auth/session';

export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  invalid: 'That email and password didn’t match.',
  code: 'That code didn’t work. Try the newest one.',
  expired: 'That took a little too long. Sign in again.',
  locked: 'Too many attempts. Try again in a few minutes.',
  config: 'Sign-in isn’t configured on this deployment.',
};

const DESCRIPTOR =
  'A private collection of interfaces, motion, type and references.\nGathered over time, kept for reference.';

const input =
  'w-full bg-transparent border-b border-hairline py-3 text-ink placeholder:text-muted focus:outline-none focus:border-black/30 transition-colors duration-150 ease-out';
const action = '-mx-1 px-1 py-2 text-ink/80 hover:text-ink transition-colors duration-150 ease-out';

/**
 * Two steps (after Kanon's sign-in): email + password, then the authenticator code.
 * The code step only appears while a valid, five-minute ticket cookie from step one exists.
 */
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;
  const message = error ? ERRORS[error] ?? null : null;
  const ticket = await verifyMfaTicket((await cookies()).get(MFA_COOKIE)?.value);
  const nextPath = safeNextPath(next);

  return (
    <main
      className="min-h-dvh bg-off-white text-ink text-[14px] leading-[1.5]"
      style={{ fontFamily: 'var(--font-sans-face)' }}
    >
      <div className="flex min-h-dvh flex-col items-center justify-center px-6">
        <div className="w-[min(380px,calc(100vw-3rem))]">
          <p className="whitespace-pre-line text-muted">{DESCRIPTOR}</p>

          {ticket ? (
            <div key="code" className="animate-tile-in mt-6 flex flex-col items-start gap-3">
              <form method="post" action="/api/auth/login" className="flex w-full flex-col items-start gap-3">
                <input type="hidden" name="step" value="code" />
                <input type="hidden" name="next" value={nextPath} />
                <label className="w-full">
                  <span className="sr-only">Authenticator code</span>
                  <input
                    name="code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9 ]{6,7}"
                    maxLength={7}
                    autoComplete="one-time-code"
                    placeholder="6-digit code from your authenticator"
                    required
                    autoFocus
                    className={`${input} tabular-nums tracking-[0.08em] placeholder:tracking-normal`}
                  />
                </label>
                <button type="submit" className={action}>
                  Sign in
                </button>
              </form>
              <form method="post" action="/api/auth/login">
                <input type="hidden" name="step" value="restart" />
                <input type="hidden" name="next" value={nextPath} />
                <button type="submit" className="-mx-1 px-1 text-muted hover:text-ink transition-colors duration-150 ease-out">
                  Start over
                </button>
              </form>
            </div>
          ) : (
            <form
              key="password"
              method="post"
              action="/api/auth/login"
              className="animate-tile-in mt-6 flex w-full flex-col items-start gap-3"
            >
              <input type="hidden" name="step" value="password" />
              <input type="hidden" name="next" value={nextPath} />
              <label className="w-full">
                <span className="sr-only">Email</span>
                <input name="email" type="email" autoComplete="username" placeholder="Email" required autoFocus className={input} />
              </label>
              <label className="w-full">
                <span className="sr-only">Password</span>
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Password"
                  required
                  className={input}
                />
              </label>
              <button type="submit" className={action}>
                Continue
              </button>
            </form>
          )}

          {message && (
            <p role="alert" className="mt-1 text-[#a0522d]">
              {message}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
