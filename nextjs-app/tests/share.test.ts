import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { NextRequest } from 'next/server';
import { accessOf, answerAccess, askForAccess, canAsk, canView, claimShare, findShare, getPendingAccess, isLive, newSecret, openApproved, sha256, shareStatus } from '@/app/lib/share';
import { printable, sharedResearch } from '@/app/lib/share-research';
import { GET as media } from '@/app/s/[token]/media/[...path]/route';
import { POST as ask } from '@/app/s/[token]/ask/route';
import { visitor } from './support/next-headers.mjs';
import { seed, store } from './support/sanity.mjs';

const HOUR = 3600_000;
const TOKEN = newSecret();
const from = (ms: number) => new Date(Date.now() + ms).toISOString();
const PIC = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const image = (hash: string) => ({ _type: 'image', asset: { _type: 'reference', _ref: `image-${hash}-800x600-jpg` } });

const item = { _id: 'item-1', _type: 'elements', fileName: 'Poster', fileType: 'jpg', fileUploaded: true, image: image(PIC), comments: [{ text: 'A PRIVATE NOTE' }] };
const link = { _id: 'share-1', _type: 'shareLink', item: { _type: 'reference', _ref: 'item-1' }, tokenHash: sha256(TOKEN), createdAt: from(-HOUR), expiresAt: from(7 * 24 * HOUR), openedAt: null, viewerHash: null, viewUntil: null, revokedAt: null };
const get = async () => (await findShare(TOKEN))!;
const set = (id: string, o: object) => Object.assign(store.get(id)!, o);
const over = () => set('share-1', { openedAt: from(-25 * HOUR), viewUntil: from(-HOUR) });

beforeEach(() => {
  seed(structuredClone(item), structuredClone(link));
  visitor.cookies = {};
});

test('a link opens for the first browser only', async () => {
  assert.equal(shareStatus(await get()), 'waiting');
  assert.equal(canView(await get(), undefined), false);
  const mine = (await claimShare(await get()))!.secret;
  assert.ok(canView(await get(), mine));
  assert.equal(canView(await get(), newSecret()), false);
  assert.equal(await claimShare(await get()), null);
  assert.equal(await findShare(newSecret()), null);
  assert.equal(await findShare('*'), null);
});

test('two browsers pressing View at once: one gets in', async () => {
  const d = await get();
  const both = await Promise.all([claimShare(d), claimShare(d)]);
  assert.equal(both.filter(Boolean).length, 1);
});

test('24 hours end, and so does an unopened link', async () => {
  const mine = (await claimShare(await get()))!.secret;
  over();
  assert.equal(canView(await get(), mine), false);
  assert.equal(shareStatus(await get()), 'ended');
  set('share-1', { openedAt: null, viewerHash: null, viewUntil: null, expiresAt: from(-1) });
  assert.equal(shareStatus(await get()), 'expired');
  assert.equal(await claimShare(await get()), null);
});

test('more time is asked for once, approved by the owner, and starts when it’s opened', async () => {
  const mine = (await claimShare(await get()))!.secret;
  assert.ok(await askForAccess(await get(), mine, 'Alex', 'For Thursday'));
  assert.equal(await askForAccess(await get(), mine, 'Alex', null), false);
  const [request] = await getPendingAccess();
  assert.equal(request.name, 'Alex');
  assert.equal(request.sameBrowser, true);

  assert.ok(await answerAccess(request.id, true));
  assert.equal(await answerAccess(request.id, false), false);
  assert.equal((await getPendingAccess()).length, 0);

  over();
  assert.equal(canView(await get(), mine), false);
  assert.ok(isLive(await get()));
  await openApproved(accessOf(await get(), mine).ready!);
  assert.ok(canView(await get(), mine));
  assert.ok(canAsk(await get(), mine), 'can ask again later');
});

test('approval lets in only the browser that asked', async () => {
  await claimShare(await get());
  const theirs = newSecret();
  assert.ok(await askForAccess(await get(), theirs, 'Sam', null));
  const [request] = await getPendingAccess();
  assert.equal(request.sameBrowser, false);
  await answerAccess(request.id, true);
  assert.equal(accessOf(await get(), newSecret()).ready, null);
  await openApproved(accessOf(await get(), theirs).ready!);
  assert.ok(canView(await get(), theirs));
});

test('a declined browser can’t keep asking, and five can wait at once', async () => {
  await claimShare(await get());
  const first = newSecret();
  await askForAccess(await get(), first, 'One', null);
  await answerAccess((await getPendingAccess())[0].id, false);
  assert.equal(canAsk(await get(), first), false);
  for (let i = 0; i < 8; i++) await askForAccess(await get(), newSecret(), `P${i}`, null);
  assert.equal((await getPendingAccess()).length, 5);
});

test('revoking ends everything the link gave', async () => {
  const mine = (await claimShare(await get()))!.secret;
  await askForAccess(await get(), mine, 'Alex', null);
  await answerAccess((await getPendingAccess())[0].id, true);
  const waiting = newSecret();
  await askForAccess(await get(), waiting, 'Sam', null);
  set('share-1', { revokedAt: from(0) });
  const d = await get();
  assert.equal(canView(d, mine), false);
  assert.equal(accessOf(d, mine).ready, null);
  assert.equal(canAsk(d, mine), false);
  assert.equal(isLive(d), false);
  assert.equal((await getPendingAccess()).length, 0);
});

test('an unopened link can’t be asked about, nor from another site', async () => {
  const post = (headers: Record<string, string> = {}) => {
    const body = new FormData();
    body.set('name', 'Alex');
    return ask(new NextRequest(`https://library.test/s/${TOKEN}/ask`, { method: 'POST', body, headers }), { params: Promise.resolve({ token: TOKEN }) });
  };
  assert.equal((await post()).headers.get('set-cookie'), null);
  assert.equal(store.size, 2);
  await claimShare(await get());
  assert.equal((await post({ 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal(store.size, 2);
  assert.match((await post()).headers.get('set-cookie') ?? '', /HttpOnly/i);
  assert.equal(store.size, 3);
});

test('a share link serves its own pictures and no others', async () => {
  const fetched: string[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (u: string) => (fetched.push(String(u)), new Response('picture'))) as typeof fetch;
  try {
    const picture = async (hash: string, cookie?: string) => {
      const file = `${hash}-800x600.jpg`;
      const req = new NextRequest(`https://library.test/s/${TOKEN}/media/images/${file}`, cookie ? { headers: { cookie: `lib_share=${cookie}` } } : undefined);
      return (await media(req, { params: Promise.resolve({ token: TOKEN, path: ['images', file] }) })).status;
    };
    assert.equal(await picture(PIC), 404, 'before opening');
    const mine = (await claimShare(await get()))!.secret;
    assert.equal(await picture(PIC, mine), 200);
    assert.equal(await picture(OTHER, mine), 404, 'something else in the library');
    assert.equal(await picture(PIC, newSecret()), 404, 'another browser');
    over();
    assert.equal(await picture(PIC, mine), 404, 'after 24 hours');
    assert.equal(fetched.length, 1);
  } finally {
    globalThis.fetch = real;
  }
});

test('shared research carries its results, and none of what’s private', async () => {
  const PRIVATE = ['MY BRIEF', 'A FOLLOW-UP', 'TOO DULL', 'A PRIVATE NOTE', 'SECRET FOLDER'];
  seed(structuredClone(item), {
    _id: 'mobbinBrief-1',
    _type: 'mobbinBrief',
    _createdAt: '2026-12-08T23:30:00Z',
    title: 'Card sorting',
    brief: 'MY BRIEF',
    turns: [{ _key: 't1', text: 'A FOLLOW-UP' }],
    feedback: [{ rating: 'poor', text: 'TOO DULL' }],
    folderName: 'SECRET FOLDER',
    searches: [{ _key: 's1', source: 'library', query: 'posters', status: 'done', why: 'Posters already kept' }, { _key: 's2', source: 'mobbin', query: 'card board', status: 'done' }],
    results: [
      { _key: 'r1', searchKey: 's1', source: 'library', appName: 'Poster', image: image(PIC), savedElement: { _ref: 'item-1' } },
      { _key: 'r2', searchKey: 's2', source: 'mobbin', appName: '7b3b99af653421475e11de2b6e612761.jpg', note: 'x', image: image(OTHER) },
    ],
  });
  const closed = (await sharedResearch('mobbinBrief-1', false))!;
  assert.equal(closed.count, 2);
  assert.equal(closed.made, '8 December 2026');
  const [kept, found] = closed.sections.map((x) => x.searches[0]);
  assert.equal(kept.why, 'Posters already kept');
  assert.deepEqual([found.results[0].title, found.results[0].note], [null, null], 'neither a file name nor a stray letter is printed');
  for (const words of PRIVATE) assert.ok(!JSON.stringify(closed).includes(words), words);
  const withBrief = JSON.stringify(await sharedResearch('mobbinBrief-1', true));
  assert.ok(withBrief.includes('MY BRIEF'));
  for (const words of PRIVATE.slice(1)) assert.ok(!withBrief.includes(words), words);
  assert.equal(await sharedResearch('mobbinBrief-2', false), null);
});

test('file names aren’t printed as titles; real names are', () => {
  for (const name of ['image (1).png', 'tobe-1.jpg', '2c796e74c9d06b8ec98bd57234567d84', '4DD79A48-8BF2-40DE-8F82-F03891A54EBB', 'CleanShot 2026-01-02 at 10.11.12@2x', 'a.jpg?stp=dst-jpg', '', null]) assert.equal(printable(name), null, String(name));
  for (const name of ['Beads from a Rosary', 'Miro', 'MUTHESIUS PARALLAX', 'Trompe l’oeil with Palettes and Miniature', 'codemap']) assert.equal(printable(name), name);
});
