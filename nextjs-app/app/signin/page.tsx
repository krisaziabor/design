import type { Metadata } from 'next';
import { safeNextPath } from '@/app/lib/auth/safeNext';

export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false, follow: false },
};

const ERRORS: Record<string, string> = {
  invalid: 'That email, password or code didn’t work.',
  locked: 'Too many attempts. Try again in a few minutes.',
  config: 'Sign-in isn’t configured on this deployment.',
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;
  const message = error ? ERRORS[error] ?? ERRORS.invalid : null;

  return (
    <main className="min-h-screen flex items-center justify-center px-4 bg-off-white dark:bg-off-black text-black dark:text-white font-[family-name:var(--font-diegrotesk)]">
      <form method="post" action="/api/auth/login" className="w-full max-w-xs flex flex-col gap-3 text-sm">
        <h1 className="mb-2 text-default-light dark:text-default-dark">Library</h1>
        <input type="hidden" name="next" value={safeNextPath(next)} />
        <label className="flex flex-col gap-1">
          <span className="text-default-light dark:text-default-dark">Email</span>
          <input
            name="email"
            type="email"
            autoComplete="username"
            required
            autoFocus
            className="border border-default-light/40 rounded px-3 py-2 bg-white dark:bg-black focus:outline-none focus:ring-2 focus:ring-default-light dark:focus:ring-default-dark"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-default-light dark:text-default-dark">Password</span>
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="border border-default-light/40 rounded px-3 py-2 bg-white dark:bg-black focus:outline-none focus:ring-2 focus:ring-default-light dark:focus:ring-default-dark"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-default-light dark:text-default-dark">Authenticator code</span>
          <input
            name="code"
            type="text"
            inputMode="numeric"
            pattern="[0-9 ]{6,7}"
            maxLength={7}
            autoComplete="one-time-code"
            required
            className="border border-default-light/40 rounded px-3 py-2 tracking-widest tabular-nums bg-white dark:bg-black focus:outline-none focus:ring-2 focus:ring-default-light dark:focus:ring-default-dark"
          />
        </label>
        {message && (
          <p role="alert" className="text-red-600 dark:text-red-400 text-xs">
            {message}
          </p>
        )}
        <button
          type="submit"
          className="mt-2 px-4 py-2 rounded bg-selected-light dark:bg-selected-dark text-selected-dark dark:text-selected-light"
        >
          Sign in
        </button>
      </form>
    </main>
  );
}
