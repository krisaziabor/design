import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { safeNextPath } from '@/app/lib/auth/safeNext';
import { getSigninDesigns, SIGNIN_WIDTHS, type SigninDesign } from '@/app/lib/signin-designs';
import { MFA_COOKIE, verifyMfaTicket } from '@/app/lib/auth/session';
import { Signature } from './Signature';
import { WallTile } from './WallTile';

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

/**
 * The page opens like a scene: the designs settle in one after another from the top, then
 * the welcome line, then the signature. In ms from the page loading. The form is there from
 * the start, so none of it is waited for.
 */
const OPENING = { firstDesign: 100, between: 60, welcome: 950, signature: 850 };

/** Deals the designs into columns, each to the shortest so far, so the bottoms land close together. */
function columns(designs: SigninDesign[], n: number) {
  const cols = Array.from({ length: n }, () => ({ h: 0, items: [] as (SigninDesign & { top: number })[] }));
  designs.forEach((d) => {
    const c = cols.reduce((a, b) => (b.h < a.h ? b : a));
    c.items.push({ ...d, top: c.h });
    c.h += 1 / d.aspect;
  });
  return cols.map((c) => c.items).filter((c) => c.length);
}

/**
 * A wall of chosen designs, fading into the page at the bottom. Pictures only: nothing says
 * what they are or where they're from.
 */
function Wall({ designs, n, sizes, opening, className }: { designs: SigninDesign[]; n: number; sizes: string; opening: boolean; className: string }) {
  const cols = columns(designs, n);
  const order = cols.flat().sort((a, b) => a.top - b.top).map((d) => d.file);
  return (
    <div
      aria-hidden
      className={`gap-3 overflow-hidden p-3 [mask-image:linear-gradient(to_bottom,black_62%,transparent)] ${className}`}
    >
      {cols.map((col, c) => (
        <div key={c} className="flex min-w-0 flex-1 flex-col gap-3">
          {col.map((d) => (
            <WallTile
              key={d.file}
              src={`/signin/media/${d.file}?w=960`}
              srcSet={SIGNIN_WIDTHS.map((w) => `/signin/media/${d.file}?w=${w} ${w}w`).join(', ')}
              sizes={sizes}
              aspect={d.aspect}
              turn={opening ? OPENING.firstDesign + order.indexOf(d.file) * OPENING.between : 0}
            />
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
  // Only on arrival: the code step and a failed try find everything in place.
  const arriving = !ticket && !message;
  const opening = arriving && designs.length > 0;

  return (
    <main
      className="flex min-h-dvh flex-col bg-off-white text-ink text-[14px] leading-[1.5] md:flex-row"
      style={{ fontFamily: 'var(--font-sans-face)' }}
    >
      {designs.length > 0 && (
        <>
          <Wall designs={designs.slice(0, 9)} n={3} sizes="33vw" opening={opening} className="flex h-[40dvh] shrink-0 md:hidden" />
          <Wall designs={designs} n={3} sizes="calc((100vw - 440px) / 3)" opening={opening} className="hidden h-dvh min-w-0 flex-1 md:sticky md:top-0 md:flex" />
        </>
      )}
      <div
        className={`flex flex-col items-center px-6 ${
          designs.length ? 'flex-1 justify-start py-10 md:min-h-dvh md:w-[440px] md:flex-none md:justify-center' : 'min-h-dvh flex-1 justify-center'
        }`}
      >
        <div className="w-[min(380px,calc(100vw-3rem))]">
          <h1 className={opening ? 'animate-tile-in' : undefined} style={opening ? { animationDelay: `${OPENING.welcome}ms` } : undefined}>
            Welcome to my design library
          </h1>
          <Signature write={arriving} wait={opening ? OPENING.signature : 0} className="mt-4 w-[108px] text-ink/60" />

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
