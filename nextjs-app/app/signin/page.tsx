import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { safeNextPath } from '@/app/lib/auth/safeNext';
import { getSigninDesigns, SIGNIN_WIDTHS, type SigninDesign } from '@/app/lib/signin-designs';
import { MFA_COOKIE, verifyMfaTicket } from '@/app/lib/auth/session';
import { Signature } from './Signature';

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

const input =
  'w-full bg-transparent border-b border-hairline py-3 text-ink placeholder:text-muted focus:outline-none focus:border-black/30 transition-colors duration-150 ease-out';
const action = '-mx-1 px-1 py-2 text-ink/80 hover:text-ink transition-colors duration-150 ease-out';

/** Deals the designs into columns, each to the shortest so far, so the bottoms land close together. */
function columns(designs: SigninDesign[], n: number) {
  const cols = Array.from({ length: n }, () => ({ h: 0, items: [] as (SigninDesign & { i: number })[] }));
  designs.forEach((d, i) => {
    const c = cols.reduce((a, b) => (b.h < a.h ? b : a));
    c.items.push({ ...d, i });
    c.h += 1 / d.aspect;
  });
  return cols.map((c) => c.items).filter((c) => c.length);
}

/** A wall of chosen designs, running off the edge. Pictures only: nothing says what they are or where they're from. */
function Wall({ designs, n, sizes, className }: { designs: SigninDesign[]; n: number; sizes: string; className: string }) {
  return (
    <div aria-hidden className={`gap-3 overflow-hidden p-3 ${className}`}>
      {columns(designs, n).map((col, c) => (
        <div key={c} className="flex min-w-0 flex-1 flex-col gap-3">
          {col.map((d) => (
            <div
              key={d.file}
              className="animate-tile-in relative shrink-0 overflow-hidden rounded-tile bg-well"
              style={{ aspectRatio: d.aspect, animationDelay: `${Math.min(d.i, 9) * 30}ms` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/signin/media/${d.file}?w=960`}
                srcSet={SIGNIN_WIDTHS.map((w) => `/signin/media/${d.file}?w=${w} ${w}w`).join(', ')}
                sizes={sizes}
                alt=""
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 rounded-tile shadow-[inset_0_0_0_1px_rgb(var(--tint)/0.08)]" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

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

  return (
    <main
      className="flex min-h-dvh flex-col bg-off-white text-ink text-[14px] leading-[1.5] md:flex-row"
      style={{ fontFamily: 'var(--font-sans-face)' }}
    >
      {designs.length > 0 && (
        <>
          <Wall designs={designs.slice(0, 9)} n={3} sizes="33vw" className="flex h-[36dvh] shrink-0 border-b border-hairline md:hidden" />
          <Wall designs={designs} n={3} sizes="calc((100vw - 440px) / 3)" className="hidden h-dvh min-w-0 flex-1 border-r border-hairline md:sticky md:top-0 md:flex" />
        </>
      )}
      <div
        className={`flex flex-col items-center px-6 ${
          designs.length ? 'flex-1 justify-start py-10 md:min-h-dvh md:w-[440px] md:flex-none md:justify-center' : 'min-h-dvh flex-1 justify-center'
        }`}
      >
        <div className="w-[min(380px,calc(100vw-3rem))]">
          <h1>Welcome to my design library</h1>
          {/* Written once on arrival; the code step and a failed try find it already signed. */}
          <Signature write={!ticket && !message} className="mt-4 w-[108px] text-ink/60" />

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
