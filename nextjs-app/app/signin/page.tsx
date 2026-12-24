import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { safeNextPath } from '@/app/lib/auth/safeNext';
import { getSigninDesigns } from '@/app/lib/signin-designs';
import { MFA_COOKIE, verifyMfaTicket } from '@/app/lib/auth/session';
import { action, input, PasswordForm } from './PasswordForm';
import { SigninFrame } from './SigninFrame';
import { Wall } from './Wall';
import { toColumns } from './wall-layout';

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
  const designs = await getSigninDesigns();
  // Only on arrival: the code step and a failed try find everything in place.
  const arriving = !ticket && !message;
  const opening = arriving && designs.length > 0;

  // Only what a visitor may know: no titles, no ids.
  const columns = toColumns(designs).map((c) => c.map(({ file, aspect, video }) => ({ file, aspect, video })));

  return (
    <SigninFrame wall={designs.length > 0 && <Wall columns={columns} opening={opening} />} opening={opening} write={arriving}>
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
        <PasswordForm key="password" next={nextPath} />
      )}

      {message && (
        <p role="alert" className="mt-1 text-[#a0522d]">
          {message}
        </p>
      )}
    </SigninFrame>
  );
}
