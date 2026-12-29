import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { NextRequest } from 'next/server';
import { DELETE, GET, POST } from '@/app/api/library-collections/share/route';
import { PATCH as patchCollection } from '@/app/api/library-collections/route';
import { PATCH as patchPages } from '@/app/api/collection-pages/route';
import { footnotes, introFromBlocks, introToBlocks, readIntro, readOrder, spokenTitle, type Intro } from '@/app/lib/collection-page';
import { newSecret } from '@/app/lib/share';
import { collectionLink, collectionPreview, shareCollection, sharedCollection, unshareCollection } from '@/app/lib/share-collection';
import { GET as media } from '@/app/s/[token]/media/[...path]/route';
import { visitor } from './support/next-headers.mjs';
import { seed, store } from './support/sanity.mjs';

const PIC = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const CROP = 'c'.repeat(40);
const UNSEEN = 'd'.repeat(40);
const image = (hash: string) => ({ _type: 'image', asset: { _type: 'reference', _ref: `image-${hash}-800x600-jpg` } });
const ref = (id: string) => ({ _type: 'reference', _ref: id });
const C = 'collection-1';

const collection = { _id: C, _type: 'collection', name: 'For a friend (project)', kind: 'project', slug: { current: 'for-a-friend' }, description: 'A PRIVATE DESCRIPTION' };
const design = { _id: 'item-1', _type: 'elements', fileName: 'Poster', fileType: 'jpg', fileUploaded: true, dateAdded: '2026-01-01', image: image(PIC), collections: [ref(C), ref('collection-2')], comments: [
  { _key: 'n1', text: 'The type', dateAdded: '2026-01-02', region: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 }, snapshot: image(CROP) },
  { _key: 'n2', text: 'This part', dateAdded: '2026-01-03', time: 2, end: 4.5 },
], look: 'HOW IT LOOKS', claudeNote: 'WHY IT WAS FILED' };
const resource = { _id: 'item-2', _type: 'elements', section: 'resources', resourceGroup: 'Galleries', fileName: 'Specimens', fileType: 'link', url: 'https://example.com', fileUploaded: true, dateAdded: '2026-01-02', collections: [ref(C)], comments: [{ _key: 'n3', text: 'A NOTE NOBODY COULD OPEN', region: { x: 0, y: 0, w: 1, h: 1 }, snapshot: image(UNSEEN) }] };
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
  for (const words of ['A PRIVATE DESCRIPTION', 'A NOTE NOBODY COULD OPEN', 'HOW IT LOOKS', 'WHY IT WAS FILED', 'SOMETHING ELSE', 'collection-2', 'nonce', 'tokenHash']) assert.ok(!sent.includes(words), words);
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

test('the notes on a design come with it, and nothing else’s do', async () => {
  const token = (await shareCollection(C))!.token!;
  const page = (await sharedCollection(token))!;
  assert.deepEqual(Object.keys(page.notes), ['item-1']);
  const [clip, area] = page.notes['item-1'];
  assert.deepEqual([clip.text, clip.time, clip.end], ['This part', 2, 4.5], 'newest first, with its clip');
  assert.deepEqual([area.text, area.region!.w, area.snapshot], ['The type', 0.5, `/s/${token}/media/images/${CROP}-800x600.jpg`]);

  const real = globalThis.fetch;
  globalThis.fetch = (async () => new Response('picture')) as typeof fetch;
  try {
    const crop = async (hash: string) => {
      const file = `${hash}-800x600.jpg`;
      return (await media(new NextRequest(`https://library.test/s/${token}/media/images/${file}`), { params: Promise.resolve({ token, path: ['images', file] }) })).status;
    };
    assert.equal(await crop(CROP), 200);
    assert.equal(await crop(UNSEEN), 404);
    store.get('item-1')!.comments = [];
    assert.equal(await crop(CROP), 404, 'deleted since');
    assert.deepEqual((await sharedCollection(token))!.notes, {});
  } finally {
    globalThis.fetch = real;
  }
});

test('a collection keeps the order it was arranged in, with new things after', async () => {
  const more = ['a', 'b', 'c'].map((x, i) => ({ ...elsewhere, _id: `item-${x}`, fileName: x, dateAdded: `2026-02-0${i + 1}`, collections: [ref(C)] }));
  for (const d of structuredClone(more)) store.set(d._id, d);
  const token = (await shareCollection(C))!.token!;
  const designs = async () => (await sharedCollection(token))!.designs.map((x) => x.id);
  assert.deepEqual(await designs(), ['item-c', 'item-b', 'item-a', 'item-1'], 'newest first until it’s arranged');
  store.get(C)!.order = ['item-1', 'gone', 'item-b'];
  assert.deepEqual(await designs(), ['item-1', 'item-b', 'item-c', 'item-a']);
  assert.ok(!JSON.stringify(await sharedCollection(token)).includes('gone'));
});

test('only a list of ids is an order', () => {
  assert.deepEqual(readOrder(['b', 'a']), ['b', 'a']);
  assert.deepEqual(readOrder([]), []);
  for (const bad of ['a', [1], ['a', 'a'], [''], ['a b'], [['a']], {}, null]) assert.equal(readOrder(bad), null);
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
  assert.equal((await patchCollection(req('PATCH', { id: C, order: ['item-1'] }))).status, 401);
  assert.equal((await patchPages(req('PATCH', { letter: 'Hi' }))).status, 401);
  assert.equal(JSON.stringify([...store.values()]), before);
});

test('an introduction survives being saved, and only an introduction can be', () => {
  const intro: Intro = [[{ text: 'One ', item: null }, { text: 'two', item: 'item-1' }], [], [{ text: 'Three\nfour', item: null }]];
  assert.deepEqual(introFromBlocks(introToBlocks(intro)), intro);
  assert.deepEqual(readIntro(intro), intro);
  assert.deepEqual(readIntro([[], [{ text: 'a', item: null }, { text: 'b', item: null }], []]), [[{ text: 'ab', item: null }]]);
  for (const bad of [null, 'words', [['words']], [[{ text: 1, item: null }]], [[{ text: 'a', item: 'javascript:alert(1)' }]], [[{ text: 'a'.repeat(12_001), item: null }]]]) assert.equal(readIntro(bad), null);
});

test('footnotes are numbered as they’re first mentioned, and one design keeps one number', () => {
  const to = (item: string | null) => ({ text: 'x', item });
  assert.deepEqual([...footnotes([[to(null), to('b'), to('a')], [to('b'), to('c')]])], [['b', 1], ['a', 2], ['c', 3]]);
  assert.equal(footnotes([[to(null)]]).size, 0);
});

test('every shared collection opens with the letter, and keeps what was written while it was the footer', async () => {
  const letter = async () => (await collectionPreview('for-a-friend'))!.letter;
  assert.equal(await letter(), null);
  seed(...structuredClone([collection, { _id: 'collectionPages', _type: 'collectionPages', footer: 'Warmly,' }]));
  assert.equal(await letter(), 'Warmly,');
  store.get('collectionPages')!.letter = '';
  assert.equal(await letter(), null, 'an emptied letter stays empty');
});

test('names nobody gave aren’t shown to visitors', () => {
  for (const t of ['Image', 'file', 'CleanShot 2025-04-15 at 11.12.18@2x', 'G8efTwZYS2RxDbdWu97t6oNt86o', '6710597ab2a055e9f07ad367_spotify 03-p-1080', 'An image added by someone on Sep 25, 2024. May present', '@someone Photo by Someone on April 01, 2025. May b'])
    assert.equal(spokenTitle(t), null, t);
  for (const t of ['Poster', 'Image editor for posters', '60fps', 'Frame.io homepage', 'Untitled (BLACK BLUE BLACK BOY)', 'Quote 2', 'Photo booth app', 'V21 Studio website']) assert.equal(spokenTitle(t), t);
});
