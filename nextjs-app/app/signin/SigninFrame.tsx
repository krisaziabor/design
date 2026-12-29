import type { ReactNode } from 'react';
import { OPENING } from './opening';
import { WELCOME } from '@/app/lib/collection-page';
import { Signature } from '@/app/components/shell/Signature';

/**
 * The page around the form: the wall, the welcome line and the signature. Also drawn by
 * /signin/arrange, so the two can't differ, and by a shared collection, which has its own `welcome`.
 */
export function SigninFrame({
  wall,
  opening,
  write,
  welcome = WELCOME,
  children,
}: {
  wall: ReactNode;
  opening: boolean;
  write: boolean;
  welcome?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main
      className="flex min-h-dvh flex-col bg-off-white text-ink text-[14px] leading-[1.5] lg:flex-row"
      style={{ fontFamily: 'var(--font-sans-face)' }}
    >
      {wall}
      <div
        className={`flex flex-col items-center px-6 ${
          wall ? 'flex-1 justify-start py-10 lg:min-h-dvh lg:w-[440px] lg:flex-none lg:justify-center' : 'min-h-dvh flex-1 justify-center'
        }`}
      >
        <div className="w-[min(380px,calc(100vw-3rem))]">
          <h1 className={opening ? 'animate-tile-in' : undefined} style={opening ? { animationDelay: `${OPENING.welcome}ms` } : undefined}>
            {welcome}
          </h1>
          <Signature write={write} wait={opening ? OPENING.signature : 0} className="mt-4 w-[108px] text-ink/60" />
          {children}
        </div>
      </div>
    </main>
  );
}
