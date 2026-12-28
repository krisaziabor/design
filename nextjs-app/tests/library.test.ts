import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getLibraryData, getResourceItems } from '@/app/lib/library';
import { getPendingLooks, readJpeg } from '@/app/lib/looks';
import { getRecentFeedback } from '@/app/lib/research-feedback';
import { buildIndexEntry, matchesAll, matchReason } from '@/app/lib/search-reasons';
import { seed } from './support/sanity.mjs';

const image = (h: string) => ({ asset: { _ref: `image-${h}-800x600-jpg` } });
const file = (h: string, ext: string) => ({ asset: { _ref: `file-${h}-${ext}` } });
const el = (id: string, o: object) => ({ _id: id, _type: 'elements', fileName: id, section: 'library', dateAdded: '2026-01-01', ...o });

test('links and YouTube videos show without an upload; a half-finished upload doesn’t', async () => {
  seed(
    el('picture', { fileType: 'jpg', fileUploaded: true, image: image('a') }),
    el('unfinished', { fileType: 'jpg' }),
    el('youtube', { fileType: 'youtube', url: 'https://youtu.be/x', thumbnail: image('b') }),
    el('article', { fileType: 'url', url: 'https://example.com', section: 'resources', resourceGroup: 'Reading' }),
  );
  assert.deepEqual((await getLibraryData()).items.map((i) => i.id).sort(), ['picture', 'youtube']);
  assert.deepEqual((await getResourceItems()).map((i) => i.id), ['article']);
});

test('what still needs describing: no words yet, or a picture that changed since', async () => {
  seed(
    el('new', { fileType: 'jpg', image: image('a') }),
    el('described', { fileType: 'jpg', image: image('b'), look: 'A poster', lookOf: 'image-b-800x600-jpg' }),
    el('replaced', { fileType: 'jpg', image: image('c'), look: 'A poster', lookOf: 'image-b-800x600-jpg' }),
    el('video', { fileType: 'mov', file: file('d', 'mov') }),
    el('described-video', { fileType: 'mp4', file: file('e', 'mp4'), thumbnail: image('f'), look: 'A loop', lookOf: 'file-e-mp4' }),
    el('gif', { fileType: 'gif', file: file('g', 'gif') }),
    el('bare-pdf', { fileType: 'pdf', file: file('h', 'pdf') }),
    el('text-only', { fileType: 'url', url: 'https://example.com' }),
  );
  const pending = new Map((await getPendingLooks()).map((p) => [p.id, p]));
  assert.deepEqual([...pending.keys()].sort(), ['gif', 'new', 'replaced', 'video']);
  assert.equal(pending.get('new')!.file, null);
  assert.equal(pending.get('video')!.file, '/media/files/d.mov');
  assert.equal(pending.get('video')!.hasPicture, false);
});

test('only real JPEGs are taken from the browser', () => {
  const jpeg = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]).toString('base64')}`;
  assert.ok(readJpeg(jpeg, 1000));
  assert.equal(readJpeg(jpeg, 10), null);
  assert.equal(readJpeg('data:image/svg+xml;base64,PHN2Zz4=', 1000), null);
  assert.equal(readJpeg('data:image/jpeg;base64,PHN2Zz4=', 1000), null);
  assert.equal(readJpeg('https://example.com/a.jpg', 1000), null);
});

test('searching finds a badly named picture by how it looks, and says why', async () => {
  seed(el('IMG_2041', { fileType: 'png', fileUploaded: true, image: image('a'), look: 'Skincare app on a frosted glass panel, soft shadows, pale green.' }));
  const [it] = (await getLibraryData()).items;
  const entry = buildIndexEntry(it, null, []);
  assert.ok(matchesAll(entry, ['frosted', 'green']));
  assert.ok(!matchesAll(entry, ['brutalist']));
  assert.deepEqual(matchReason(entry, ['frosted']).section, 'look');
  assert.match(matchReason(entry, ['frosted']).why!, /frosted glass/);
});

test('planning learns from ratings and from what was saved, but not from finds already in the library', async () => {
  seed(
    { _id: 'b1', _type: 'mobbinBrief', _updatedAt: '2026-02-01', brief: 'Dashboards', searches: [{ _key: 's1', query: 'finance dashboard', source: 'mobbin' }, { _key: 's2', query: 'unused', source: 'arena' }],
      results: [{ source: 'mobbin', searchKey: 's1', appName: 'Ramp', savedElement: { _ref: 'x' } }, { source: 'mobbin', searchKey: 's1', appName: 'Brex' }] },
    { _id: 'b2', _type: 'mobbinBrief', _updatedAt: '2026-01-01', brief: 'Posters', searches: [{ _key: 's1', query: 'poster', source: 'arena' }], feedback: [{ rating: 'good', at: '2026-01-02' }], results: [] },
    { _id: 'b3', _type: 'mobbinBrief', _updatedAt: '2026-03-01', brief: 'Library only', searches: [], results: [{ source: 'library', savedElement: { _ref: 'y' } }] },
  );
  const past = await getRecentFeedback();
  assert.deepEqual(past.map((p) => p.rating), ['saved', 'good']);
  assert.match(past[0].text!, /kept 1 of 2 .*Ramp/);
  assert.equal(past[0].searches.length, 1);
});
