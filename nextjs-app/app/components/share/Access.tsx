import React from 'react';
import { VIEW_HOURS, type Access } from '@/app/lib/share';
import KeepLooking from './KeepLooking';

const field = 'w-full rounded-[6px] border border-black/[0.1] bg-surface px-2.5 text-ink outline-none transition-colors duration-150 ease-out placeholder:text-muted focus:border-black/[0.25]';

/** Who's asking, and why. A plain form, so it works before any script has loaded. */
export function AskForm({ token }: { token: string }) {
  return (
    <form method="post" action={`/s/${token}/ask`} className="flex w-full flex-col gap-2 text-left">
      <input name="name" required maxLength={80} autoComplete="name" placeholder="Name" aria-label="Name" className={`h-9 ${field}`} />
      <textarea name="note" maxLength={500} rows={2} placeholder="What it’s for (optional)" aria-label="What it’s for (optional)" className={`resize-none py-2 ${field}`} />
      <button type="submit" className="h-9 w-full rounded-[6px] bg-ink px-3 text-off-white transition-colors duration-150 ease-out hover:bg-ink/90">
        Send request
      </button>
    </form>
  );
}

/** At the foot of something shared: how long it's here for, and a way to ask for longer before that's up. */
export function TimeLeft({ access, token, mayAsk }: { access: Access; token: string; mayAsk: boolean }) {
  const hours = Math.max(1, Math.round((Date.parse(access.until!) - Date.now()) / 3600_000));
  const { asked, ready } = access;
  return (
    <div id="access" className="flex max-w-[560px] flex-col gap-2 text-muted">
      <p>
        Here for about {hours} more {hours === 1 ? 'hour' : 'hours'}, in this browser only.
        {ready && ` Another ${VIEW_HOURS} hours are approved, and can be started here once these are up.`}
        {asked?.status === 'pending' && ' More time has been asked for.'}
        {asked?.status === 'declined' && ' The request for more time was declined.'}
      </p>
      {asked?.status === 'pending' && <KeepLooking />}
      {mayAsk && (
        <details>
          <summary className="w-fit cursor-pointer list-none underline decoration-black/20 underline-offset-[3px] transition-colors duration-150 ease-out hover:text-ink hover:decoration-ink [&::-webkit-details-marker]:hidden">
            Ask for more time
          </summary>
          <div className="max-w-[380px] pt-3">
            <AskForm token={token} />
          </div>
        </details>
      )}
    </div>
  );
}
