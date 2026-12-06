#!/usr/bin/env node
/**
 * Backfill resizable image assets for still images that were uploaded as Sanity *files*.
 *
 * Sanity's image pipeline (?w=640&auto=format) only works on image assets, so the
 * library grid currently downloads ~470 full-size originals. For each element whose
 * fileType is jpg/png/webp/avif and that has a `file` but no `image`, this:
 *   1. downloads the original file
 *   2. uploads the same bytes as an image asset
 *   3. sets element.image to that asset (element.file is left untouched)
 *
 * Safe to re-run: elements that already have an image are skipped.
 *
 *   node scripts/backfillImageAssets.mjs              # dry run: counts only, writes nothing
 *   node scripts/backfillImageAssets.mjs --apply      # do it
 *   node scripts/backfillImageAssets.mjs --apply --limit 5
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createClient } from '@sanity/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const limitIdx = args.indexOf('--limit');
const LIMIT = limitIdx >= 0 ? Number(args[limitIdx + 1]) : Infinity;
const CONCURRENCY = 4;

const client = createClient({
  projectId: process.env.SANITY_STUDIO_PROJECT_ID,
  dataset: process.env.SANITY_STUDIO_DATASET,
  token: process.env.SANITY_API_TOKEN,
  apiVersion: '2024-10-28',
  useCdn: false,
});

const targets = await client.fetch(
  `*[_type == "elements" && fileType in ["jpg","jpeg","png","webp","avif"] && defined(file.asset) && !defined(image.asset)]
    | order(dateAdded desc) {
      _id, fileType,
      "url": file.asset->url,
      "size": file.asset->size,
      "name": file.asset->originalFilename
    }`,
);

const totalMb = targets.reduce((s, t) => s + (t.size || 0), 0) / 1e6;
console.log(`${targets.length} elements need an image asset (${totalMb.toFixed(0)} MB to re-upload).`);
if (!APPLY) {
  console.log('Dry run: nothing written. Re-run with --apply to backfill.');
  process.exit(0);
}

const queue = targets.slice(0, LIMIT);
let done = 0;
let failed = 0;

async function processOne(t) {
  try {
    const res = await fetch(t.url);
    if (!res.ok) throw new Error(`download ${res.status}`);
    const buffer = Buffer.from(await res.arrayBuffer());
    const asset = await client.assets.upload('image', buffer, { filename: t.name || `${t._id}.${t.fileType}` });
    await client
      .patch(t._id)
      .set({ image: { _type: 'image', asset: { _type: 'reference', _ref: asset._id } } })
      .commit({ autoGenerateArrayKeys: true });
    done++;
  } catch (err) {
    failed++;
    console.warn(`  ✗ ${t._id} (${t.fileType}): ${err.message}`);
  }
  const n = done + failed;
  if (n % 25 === 0 || n === queue.length) console.log(`  ${n}/${queue.length}  (${failed} failed)`);
}

for (let i = 0; i < queue.length; i += CONCURRENCY) {
  await Promise.all(queue.slice(i, i + CONCURRENCY).map(processOne));
}

console.log(`Done: ${done} backfilled, ${failed} failed.`);
