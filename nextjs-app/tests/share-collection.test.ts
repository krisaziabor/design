import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { NextRequest } from 'next/server';
import { DELETE, GET, POST } from '@/app/api/library-collections/share/route';
import { PATCH as patchCollection } from '@/app/api/library-collections/route';
import { PATCH as patchPages } from '@/app/api/collection-pages/route';
import { arrange, introFromBlocks, introToBlocks, readIntro, spokenTitle, type Intro } from '@/app/lib/collection-page';
import type { LibraryItem } from '@/app/lib/library-types';
import { newSecret } from '@/app/lib/share';
import { collectionLink, collectionPreview, shareCollection, sharedCollection, unshareCollection } from '@/app/lib/share-collection';
import { GET as media } from '@/app/s/[token]/media/[...path]/route';
import { visitor } from './support/next-headers.mjs';
import { seed, store } from './support/sanity.mjs';

const PIC = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const image = (hash: string) => ({ _type: 'image', asset: { _type: 'reference', _ref: `image-${hash}-800x600-jpg` } });
const ref = (id: string) => ({ _type: 'reference', _ref: id });
const C = 'collection-1';

const collection = { _id: C, _type: 'collection', name: 'For a friend (project)', kind: 'project', slug: { current: 'for-a-friend' }, description: 'A PRIVATE DESCRIPTION' };
const design = { _id: 'item-1', _type: 'elements', fileName: 'Poster', fileType: 'jpg', fileUploaded: true, dateAdded: '2026-01-01', image: image(PIC), collections: [ref(C), ref('collection-2')], comments: [{ text: 'A PRIVATE NOTE' }], look: 'HOW IT LOOKS', claudeNote: 'WHY IT WAS FILED' };
const resource = { _id: 'item-2', _type: 'elements', section: 'resources', resourceGroup: 'Galleries', fileName: 'Specimens', fileType: 'link', url: 'https://example.com', fileUploaded: true, dateAdded: '2026-01-02', collections: [ref(C)] };
const elsewhere = { _id: 'item-3', _type: 'elements', fileName: 'SOMETHING ELSE', fileType: 'jpg', fileUploaded: true, dateAdded: '2026-01-03', image: image(OTHER), collections: [ref('collection-2')] };

beforeEach(() => {
  seed(...structuredClone([collection, design, resource, elsewhere]));
  visitor.cookies = {};
});

test('a collection has one link, until it’s turned off', async () => {
  assert.deepEqual(await collectionLink(C), { on: false, token: null });
  const first = (await shareCollection(C))!.token!;
  assert.equal((await shareCollection(C))!.token, first, 'sharing again keeps the link');
  assert.equal((await collectionLink(C))!.token, first, 'and it can be looked up again');
  assert.ok(!JSON.stringify([...store.values()]).includes(first), 'the link itself isn’t stored');
  assert.ok(await sharedCollection(first));

  await unshareCollection(C);
  assert.equal(await sharedCollection(first), null);
  const second = (await shareCollection(C))!.token!;
  assert.notEqual(second, first);
  assert.equal(await sharedCollection(first), null, 'the old link stays off');
  assert.ok(await sharedCollection(second));
});

test('nothing opens a collection that isn’t shared', async () => {
  for (const t of [newSecret(), '', '*', 'undefined', 'null']) assert.equal(await sharedCollection(t), null, t);
});

test('a link made with another secret still says it’s on', async () => {
  await shareCollection(C);
  const real = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = 'another-secret-another-secret-another';
  try {
    assert.deepEqual(await collectionLink(C), { on: true, token: null });
  } finally {
    process.env.AUTH_SECRET = real;
  }
});

test('a shared collection has its designs and resources, and nothing private', async () => {
  const token = (await shareCollection(C))!.token!;
  const page = (await sharedCollection(token))!;
  assert.deepEqual(page.designs.map((x) => x.id), ['item-1']);
  assert.deepEqual(page.resources.map((x) => x.id), ['item-2']);
  const sent = JSON.stringify(page);
  for (const words of ['A PRIVATE DESCRIPTION', 'A PRIVATE NOTE', 'HOW IT LOOKS', 'WHY IT WAS FILED', 'SOMETHING ELSE', 'collection-2', 'nonce', 'tokenHash']) assert.ok(!sent.includes(words), words);
  assert.ok(page.designs[0].image!.startsWith(`/s/${token}/media/`));
});

test('a link serves the collection’s own pictures, as it is now', async () => {
  const token = (await shareCollection(C))!.token!;
  const real = globalThis.fetch;
  globalThis.fetch = (async () => new Response('picture')) as typeof fetch;
  try {
    const picture = async (hash: string, t = token) => {
      const file = `${hash}-800x600.jpg`;
      return (await media(new NextRequest(`https://library.test/s/${t}/media/images/${file}`), { params: Promise.resolve({ token: t, path: ['images', file] }) })).status;
    };
    assert.equal(await picture(PIC), 200);
    assert.equal(await picture(OTHER), 404, 'something else in the library');
    assert.equal(await picture(PIC, newSecret()), 404, 'another link');
    store.get('item-3')!.collections = [ref(C)];
    assert.equal(await picture(OTHER), 200, 'added since');
    store.get('item-1')!.collections = [];
    assert.equal(await picture(PIC), 404, 'taken out since');
    await unshareCollection(C);
    assert.equal(await picture(OTHER), 404, 'turned off');
  } finally {
    globalThis.fetch = real;
  }
});

test('words that led to something taken out are only words', async () => {
  const intro: Intro = [[{ text: 'Start with ', item: null }, { text: 'this', item: 'item-1' }, { text: ' and ', item: null }, { text: 'that', item: 'item-3' }]];
  store.get(C)!.intro = introToBlocks(intro);
  const page = (await collectionPreview('for-a-friend'))!;
  assert.deepEqual(page.intro[0].map((s) => s.item), [null, 'item-1', null, null]);
});

test('only the owner can share or write', async () => {
  const req = (method: string, body?: object) => new NextRequest(`https://library.test/api/x?id=${C}`, { method, ...(body && { body: JSON.stringify(body) }) });
  const before = JSON.stringify([...store.values()]);
  assert.equal((await GET(req('GET'))).status, 401);
  assert.equal((await POST(req('POST', { id: C }))).status, 401);
  assert.equal((await DELETE(req('DELETE', { id: C }))).status, 401);
  assert.equal((await patchCollection(req('PATCH', { id: C, welcome: 'Hi' }))).status, 401);
  assert.equal((await patchPages(req('PATCH', { footer: 'Hi' }))).status, 401);
  assert.equal(JSON.stringify([...store.values()]), before);
});

test('an introduction survives being saved, and only an introduction can be', () => {
  const intro: Intro = [[{ text: 'One ', item: null }, { text: 'two', item: 'item-1' }], [], [{ text: 'Three\nfour', item: null }]];
  assert.deepEqual(introFromBlocks(introToBlocks(intro)), intro);
  assert.deepEqual(readIntro(intro), intro);
  assert.deepEqual(readIntro([[], [{ text: 'a', item: null }, { text: 'b', item: null }], []]), [[{ text: 'ab', item: null }]]);
  for (const bad of [null, 'words', [['words']], [[{ text: 1, item: null }]], [[{ text: 'a', item: 'javascript:alert(1)' }]], [[{ text: 'a'.repeat(12_001), item: null }]]]) assert.equal(readIntro(bad), null);
});

test('designs and resources are placed by the layout', () => {
  const item = (id: string, dateAdded: string) => ({ id, dateAdded }) as LibraryItem;
  const designs = [item('d2', '3'), item('d1', '1')];
  const resources = [item('r1', '2')];
  const ids = (o: Partial<Parameters<typeof arrange>[0]>) => {
    const a = arrange({ layout: 'together', show: null, designs, resources, narrowed: false, ...o });
    return [a.grid.map((x) => x.id).join(), a.list.map((x) => x.id).join(), a.active];
  };
  assert.deepEqual(ids({}), ['d2,d1', 'r1', null]);
  assert.deepEqual(ids({ narrowed: true }), ['d2,d1', '', null]);
  assert.deepEqual(ids({ layout: 'tabs' }), ['d2,d1', '', 'designs']);
  assert.deepEqual(ids({ layout: 'tabs', show: 'resources' }), ['', 'r1', 'resources']);
  assert.deepEqual(ids({ layout: 'mixed' }), ['d2,r1,d1', '', 'all']);
  assert.deepEqual(ids({ layout: 'mixed', show: 'resources' }), ['r1', '', 'resources']);
  assert.deepEqual(ids({ layout: 'tabs', designs: [] }), ['', 'r1', null], 'no pills when there’s only one kind');
});

test('names nobody gave aren’t shown to visitors', () => {
  for (const t of ['Image', 'file', 'CleanShot 2025-04-15 at 11.12.18@2x', 'G8efTwZYS2RxDbdWu97t6oNt86o', '6710597ab2a055e9f07ad367_spotify 03-p-1080', 'An image added by someone on Sep 25, 2024. May present', '@someone Photo by Someone on April 01, 2025. May b'])
    assert.equal(spokenTitle(t), null, t);
  for (const t of ['Poster', 'Image editor for posters', '60fps', 'Frame.io homepage', 'Untitled (BLACK BLUE BLACK BOY)', 'Quote 2', 'Photo booth app', 'V21 Studio website']) assert.equal(spokenTitle(t), t);
});
