import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { getSession } from '@/app/lib/auth/server';
import SharedResearchView from '@/app/components/share/SharedResearchView';
import { AskForm, TimeLeft } from '@/app/components/share/Access';
import Sheet from '@/app/components/share/paper/Sheet';
import { PAPER } from '@/app/lib/paper';
import KeepLooking from '@/app/components/share/KeepLooking';
import { accessOf, canAsk, findShare, sharedItem, shareStatus, VIEW_HOURS, VIEWER_COOKIE, type SharedItem } from '@/app/lib/share';
import { sharedResearch } from '@/app/lib/share-research';

export const dynamic = 'force-dynamic';
// Says nothing about the item, so a chat preview of the link shows nothing either.
export const metadata: Metadata = { title: 'Shared reference', robots: { index: false, follow: false, nocache: true } };

const youtubeId = (url: string | null) => url?.match(/(?:youtube\.com\/.*[?&]v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/)?.[1] ?? null;
const VIDEO = new Set(['mp4', 'mov', 'webm']);

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-off-white text-[14px] leading-[1.4] text-ink">
      <div className="flex flex-1 flex-col">{children}</div>
      <p className="px-5 pb-5 text-center text-muted">Shared from a private design library</p>
    </div>
  );
}

function Notice({ title, body, paper = false, children }: { title: string; body: string; paper?: boolean; children?: React.ReactNode }) {
  // Research comes on paper, so what's said about it does too.
  if (paper)
    return (
      <div className="flex min-h-dvh bg-[rgb(var(--desk))] p-3 text-[14px] leading-[1.4] text-ink">
        <Sheet paper={PAPER} className="m-auto w-full max-w-[420px] animate-sheet-in">
          <div className="flex min-h-[460px] flex-col justify-between gap-12 p-7">
            <div className="flex flex-col gap-3">
              <h1 className="font-content text-[30px] leading-[1.1] tracking-[-0.015em]">{title}</h1>
              <p className="text-muted">{body}</p>
            </div>
            {children}
          </div>
        </Sheet>
      </div>
    );
  return (
    <Frame>
      <div className="m-auto flex w-full max-w-[380px] flex-col gap-4 px-5 py-16">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-content text-[18px] leading-[1.3]">{title}</h1>
          <p className="text-muted">{body}</p>
        </div>
        {children}
      </div>
    </Frame>
  );
}

/** /s/<token>: a one-time link to one item, or one research page. */
export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const share = await findShare(token);
  const status = share ? shareStatus(share) : null;

  const unavailable = (
    <Notice title="This link isn’t available" body="It may have been taken back, or what it showed is gone. Ask whoever sent it for a new one." />
  );
  if (!share || !status || !share.exists || status === 'revoked') return unavailable;

  const paper = Boolean(share.briefId);
  if (status === 'waiting') {
    const owner = await getSession();
    return (
      <Notice
        paper={paper}
        title={share.briefId ? 'Design research' : 'A shared design reference'}
        body={`It opens once, in this browser, and stays here for ${VIEW_HOURS} hours. Nobody else can open the link after that.`}
      >
        <form method="post" action={`/s/${token}/open`} className="flex flex-col gap-2">
          <button type="submit" className="h-9 w-full rounded-[6px] bg-ink px-3 text-off-white transition-colors duration-150 ease-out hover:bg-ink/90">
            View
          </button>
          {owner && (
            <p className="text-muted">
              This browser is signed in to the library. Opening the link here uses it up, and the person it was meant for can’t see it.
            </p>
          )}
        </form>
      </Notice>
    );
  }

  const store = await cookies();
  const secret = store.get(VIEWER_COOKIE)?.value;
  const access = accessOf(share, secret);
  const mayAsk = canAsk(share, secret);

  if (!access.until) {
    if (access.ready) {
      return (
        <Notice paper={paper} title="More access is approved" body={`It opens in this browser and stays here for ${VIEW_HOURS} hours.`}>
          <form method="post" action={`/s/${token}/open`}>
            <button type="submit" className="h-9 w-full rounded-[6px] bg-ink px-3 text-off-white transition-colors duration-150 ease-out hover:bg-ink/90">
              View
            </button>
          </form>
        </Notice>
      );
    }
    if (access.asked?.status === 'pending') {
      return (
        <Notice paper={paper} title="Request sent" body="Once it’s approved, it can be opened from this page, in this browser. Keep the link to come back later.">
          <KeepLooking />
        </Notice>
      );
    }
    if (access.asked?.status === 'declined') return <Notice paper={paper} title="The request was declined" body="Ask whoever sent the link about it." />;
    return (
      <Notice
        paper={paper}
        title={access.before ? `The ${VIEW_HOURS} hours are up` : status === 'expired' ? 'This link has expired' : 'This link isn’t open in this browser'}
        body={mayAsk ? `Whoever shared it can approve ${access.before ? 'another' : ''} ${VIEW_HOURS} hours here.`.replace('  ', ' ') : 'It can’t take more requests. Ask whoever sent it for a new one.'}
      >
        {mayAsk && <AskForm token={token} />}
      </Notice>
    );
  }
  const footer = <TimeLeft access={access} token={token} mayAsk={mayAsk} />;

  if (share.briefId) {
    const research = await sharedResearch(share.briefId, share.withBrief);
    if (!research) return unavailable;
    return <SharedResearchView research={research} media={`/s/${token}/media/images`} access={footer} />;
  }

  const item = share.itemId ? await sharedItem(share.itemId) : null;
  if (!item) return unavailable;

  return (
    <Frame>
      <main className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col gap-6 px-5 pb-10 pt-8 md:pt-12">
        <Media item={item} token={token} />
        <div className="mx-auto flex w-full max-w-[680px] flex-col gap-3">
          <h1 className="font-content text-[18px] leading-[1.3]">{item.title}</h1>
          {item.caption && <p className="whitespace-pre-line font-content text-ink/80">{item.caption}</p>}
          <dl className="grid grid-cols-[88px_1fr] gap-x-4 gap-y-1.5 text-muted">
            {item.creator && (
              <>
                <dt>Creator</dt>
                <dd className="text-ink">
                  {item.creator.url ? (
                    <a href={item.creator.url} target="_blank" rel="noopener noreferrer" className="underline decoration-black/20 underline-offset-[3px] hover:decoration-ink">
                      {item.creator.name || item.creator.handle}
                    </a>
                  ) : (
                    item.creator.name || item.creator.handle
                  )}
                  {item.creator.name && item.creator.handle && <span className="text-muted"> @{item.creator.handle.replace(/^@/, '')}</span>}
                </dd>
              </>
            )}
            {item.url && (
              <>
                <dt>Source</dt>
                <dd className="min-w-0 truncate text-ink">
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="underline decoration-black/20 underline-offset-[3px] hover:decoration-ink">
                    {(() => {
                      try {
                        return new URL(item.url).hostname.replace(/^www\./, '');
                      } catch {
                        return item.url;
                      }
                    })()}{' '}
                    ↗
                  </a>
                </dd>
              </>
            )}
          </dl>
          {footer}
        </div>
      </main>
    </Frame>
  );
}

function Media({ item, token }: { item: SharedItem; token: string }) {
  const base = `/s/${token}/media`;
  const box = 'mx-auto max-h-[72dvh] max-w-full rounded-[4px] border border-black/[0.08] bg-well';
  const yt = item.fileType === 'youtube' ? youtubeId(item.url) : null;
  if (yt) {
    return (
      <div className="mx-auto aspect-video w-full max-w-[960px] overflow-hidden rounded-[4px] border border-black/[0.08] bg-well">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${yt}`}
          // YouTube won’t play without knowing which site it’s on. This sends the site’s address only, never the page’s.
          referrerPolicy="strict-origin"
          title={item.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="h-full w-full"
        />
      </div>
    );
  }
  if (item.file && VIDEO.has(item.fileType)) {
    return (
      <video
        src={`${base}/files/${item.file}`}
        poster={item.image ? `${base}/images/${item.image.file}?w=1600&auto=format&q=95` : undefined}
        controls
        autoPlay
        muted
        loop
        playsInline
        className={box}
      />
    );
  }
  if (item.file && item.fileType === 'pdf') {
    return (
      <a href={`${base}/files/${item.file}`} target="_blank" rel="noopener noreferrer" className="mx-auto rounded-[6px] bg-ink px-3 py-2 text-off-white">
        Open the PDF ↗
      </a>
    );
  }
  const src = item.image
    ? `${base}/images/${item.image.file}?w=2000&fit=max&auto=format&q=95`
    : item.file && ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'svg'].includes(item.fileType)
      ? `${base}/files/${item.file}`
      : null;
  if (!src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={item.title} style={item.image ? { aspectRatio: item.image.aspect } : undefined} className={`${box} object-contain`} />
  );
}
