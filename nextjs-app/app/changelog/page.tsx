import type { Metadata } from 'next';
import AppShell from '@/app/components/shell/AppShell';
import { CHANGELOG } from '@/app/lib/changelog';

export const metadata: Metadata = { title: 'Changelog' };

function formatDate(day: string) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/** /changelog: what changed on the site, newest first. */
export default function ChangelogPage() {
  return (
    <AppShell title="Changelog">
      <div className="mx-auto max-w-[720px] px-4 pb-24 pt-4 text-[14px] leading-[1.5] md:px-6">
        <ol className="flex flex-col">
          {CHANGELOG.map((e, i) => (
            <li key={`${e.date}-${i}`} className="grid gap-x-8 gap-y-1 border-b border-hairline py-6 first:pt-2 md:grid-cols-[140px_1fr]">
              <time dateTime={e.date} className="text-muted">
                {formatDate(e.date)}
              </time>
              <div>
                <h2 className="font-content text-[16px] leading-[1.35]">{e.title}</h2>
                <ul className="mt-2 flex flex-col gap-1.5 text-ink/80">
                  {e.changes.map((c) => (
                    <li key={c} className="grid grid-cols-[12px_1fr] gap-1">
                      <span className="text-black/25" aria-hidden>
                        –
                      </span>
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </AppShell>
  );
}
