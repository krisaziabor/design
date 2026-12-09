import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Not found' };

/**
 * 404: a missing item or a mistyped address. Standalone, with none of the library's
 * chrome, since a bad share-link path can land someone who isn't signed in here too.
 */
export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-off-white text-[14px] leading-[1.4] text-ink">
      <div className="m-auto flex w-full max-w-[380px] flex-col gap-4 px-5 py-16">
        <p className="tabular-nums text-muted">404</p>
        <div className="flex flex-col gap-1.5">
          <h1 className="font-content text-[18px] leading-[1.3]">Nothing here</h1>
          <p className="text-muted">There’s nothing at this address. It may have been deleted, or the link may be mistyped.</p>
        </div>
        <Link
          href="/"
          className="-ml-2 self-start rounded-box px-2 py-1 text-ink transition-colors duration-150 ease-out hover:bg-black/[0.04]"
        >
          ← Back to the library
        </Link>
      </div>
    </div>
  );
}
