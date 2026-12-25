'use client';

import React, { useEffect, useState } from 'react';
import { toast } from '@/app/components/shell/toast';
import { EXTENSION } from '@/app/lib/extension';

/**
 * Getting the Chrome extension, or a newer one. The extension leaves its version on the
 * page (data-library-extension on <html>), so once it's here this shrinks to a reminder.
 */
export default function GetExtension({ empty }: { empty: boolean }) {
  const [installed, setInstalled] = useState<string | null | undefined>(undefined);
  useEffect(() => setInstalled(document.documentElement.dataset.libraryExtension ?? null), []);
  if (installed === undefined) return null;

  const current = installed === EXTENSION.version;
  const copy = () =>
    navigator.clipboard.writeText('chrome://extensions').then(
      () => toast.success('Address copied'),
      () => toast.error('Couldn’t copy'),
    );
  const download = (
    <a
      href={EXTENSION.file}
      download
      className="inline-flex h-7 items-center rounded-box border border-black/[0.08] px-2.5 text-ink transition-colors duration-150 ease-out hover:border-black/[0.16]"
    >
      {installed ? 'Download the new version' : 'Download the extension'}
    </a>
  );
  const address = (
    <button
      type="button"
      onClick={copy}
      title="Copy the address"
      className="text-ink underline decoration-black/15 underline-offset-[3px] hover:decoration-black/40"
    >
      chrome://extensions
    </button>
  );

  return (
    <section className={`${empty ? 'mt-2' : 'border-t border-hairline pt-6'} max-w-[60ch] text-muted`}>
      <p className="mb-2 font-content italic">The Chrome extension</p>
      {current ? (
        <p>
          On any page, press its button in Chrome’s toolbar or <kbd className="font-sans text-ink">⌥⇧L</kbd>, then click a picture, a video, part of the page, or
          the whole page. Link only (<kbd className="font-sans text-ink">L</kbd>) saves just the address, with the site’s own preview image.
        </p>
      ) : installed ? (
        <>
          <p>There’s a newer version. Download it, replace the old folder’s contents with it, then press the reload arrow on its card in {address}.</p>
          <p className="mt-3">{download}</p>
        </>
      ) : (
        <>
          <p>Point at a picture, a video, part of a page or the whole page, or save just the link, and it waits here for review.</p>
          <ol className="my-3 list-decimal space-y-1 pl-5 marker:tabular-nums">
            <li>Download it and unzip it somewhere it can stay.</li>
            <li>Open {address} and turn on Developer mode, at the top right.</li>
            <li>Press Load unpacked and choose the unzipped folder.</li>
            <li>Pin it from the puzzle-piece menu, so its button is always there.</li>
          </ol>
          <p className="mb-3">If Developer mode is greyed out, a company manages that Chrome and the extension can’t be installed there.</p>
          {download}
        </>
      )}
    </section>
  );
}
