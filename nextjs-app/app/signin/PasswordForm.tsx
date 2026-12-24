export const input =
  'w-full bg-transparent border-b border-hairline py-3 text-ink placeholder:text-muted focus:outline-none focus:border-black/30 transition-colors duration-150 ease-out';
export const action = '-mx-1 px-1 py-2 text-ink/80 hover:text-ink transition-colors duration-150 ease-out';

export function PasswordForm({ next }: { next: string }) {
  return (
    <form method="post" action="/api/auth/login" className="animate-tile-in mt-6 flex w-full flex-col items-start gap-3">
      <input type="hidden" name="step" value="password" />
      <input type="hidden" name="next" value={next} />
      <label className="w-full">
        <span className="sr-only">Email</span>
        <input name="email" type="email" autoComplete="username" placeholder="Email" required autoFocus className={input} />
      </label>
      <label className="w-full">
        <span className="sr-only">Password</span>
        <input name="password" type="password" autoComplete="current-password" placeholder="Password" required className={input} />
      </label>
      <button type="submit" className={action}>
        Continue
      </button>
    </form>
  );
}
