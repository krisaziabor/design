'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { MAX_FOOTER, MAX_WELCOME, WELCOME, type CollectionPage } from '@/app/lib/collection-page';
import { patchJson } from './autosave';
import { CollectionShareButton } from './CollectionShare';
import EditableText from './EditableText';
import IntroEditor from './IntroEditor';
import LayoutSwitch from './LayoutSwitch';
import SharedCollection from './SharedCollection';

/**
 * A shared collection as a visitor sees it, for the owner: the same page, with its welcome,
 * introduction and footer written in place. The bar at the bottom is the only thing on it a
 * visitor doesn't get.
 */
export default function CollectionEditor({ page, shared: initial }: { page: CollectionPage; shared: boolean }) {
  const open = useSearchParams().has('open');
  const [layout, setLayout] = useState(page.layout);
  const [shared, setShared] = useState(initial);
  // Kept here, so going between the welcome and the collection doesn't lose what was just written.
  const [words, setWords] = useState({ welcome: page.welcome ?? '', intro: page.intro, footer: page.footer ?? '' });
  const items = React.useMemo(() => [...page.designs, ...page.resources], [page]);
  const both = page.designs.length > 0 && page.resources.length > 0;

  return (
    <>
      <SharedCollection
        page={page}
        media="/media"
        editing={{
          layout,
          welcome: (
            <EditableText
              label="Welcome message"
              placeholder={WELCOME}
              value={words.welcome}
              max={MAX_WELCOME}
              save={(welcome, leaving) => {
                setWords((w) => ({ ...w, welcome }));
                return patchJson('/api/library-collections', { id: page.id, welcome }, leaving);
              }}
            />
          ),
          intro: (onOpen) => <IntroEditor collectionId={page.id} intro={words.intro} items={items} onOpen={onOpen} onChange={(intro) => setWords((w) => ({ ...w, intro }))} />,
          footer: (
            <EditableText
              label="Footer, on every shared collection"
              placeholder="A few words for the foot of every shared collection…"
              value={words.footer}
              max={MAX_FOOTER}
              save={(footer, leaving) => {
                setWords((w) => ({ ...w, footer }));
                return patchJson('/api/collection-pages', { footer }, leaving);
              }}
            />
          ),
        }}
      />
      <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-3 text-[14px] leading-[1.4] text-ink">
        <div className="flex max-w-full items-center gap-4 overflow-x-auto whitespace-nowrap rounded-[10px] border border-black/[0.08] bg-off-white/95 py-1.5 pl-3 pr-1.5 shadow-[0_12px_40px_-16px_rgba(0,0,0,0.3)] backdrop-blur-md no-scrollbar">
          <Link href={`/?collection=${encodeURIComponent(page.slug)}`} className="text-muted transition-colors duration-150 ease-out hover:text-ink">
            Back to the library
          </Link>
          {open && both && (
            <>
              <span aria-hidden className="h-3 w-px shrink-0 bg-hairline" />
              <LayoutSwitch
                value={layout}
                onChange={(next) => {
                  setLayout(next);
                  void patchJson('/api/collection-pages', { layout: next });
                }}
              />
            </>
          )}
          <CollectionShareButton collection={{ id: page.id, slug: page.slug, name: page.name, shared }} onChanged={setShared} page={false} />
        </div>
      </div>
    </>
  );
}
