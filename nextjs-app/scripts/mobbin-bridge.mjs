#!/usr/bin/env node
// Mobbin bridge. Run by the scheduled Claude task on the personal Mac, which has the
// Mobbin connector. Claude does the searching; this script does the Sanity side.
//
//   node scripts/mobbin-bridge.mjs pending          # claim queued searches → JSON on stdout
//   node scripts/mobbin-bridge.mjs ingest <id> <file.json>   # save a search_screens result
//   node scripts/mobbin-bridge.mjs fail <id> "<message>"     # mark a search as failed
//
// Reads Sanity settings from nextjs-app/.env (needs a token with write access).
import nextEnv from '@next/env';
import { createClient } from '@sanity/client';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');
nextEnv.loadEnvConfig(appDir);
const env = process.env;

const client = createClient({
  projectId: env.NEXT_PUBLIC_SANITY_PROJECT_ID,
  dataset: env.NEXT_PUBLIC_SANITY_DATASET,
  apiVersion: '2024-10-28',
  useCdn: false,
  token: env.SANITY_API_WRITE_TOKEN || env.SANITY_API_READ_TOKEN,
});

const MAX_PER_RUN = 5;
const RESULTS_PER_SEARCH = 20;
const STALE_MS = 20 * 60 * 1000;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const ID_RE = /^mobbinQuery-[a-f0-9-]{36}$/;

const isMobbinHost = (h) => h === 'mobbin.com' || h.endsWith('.mobbin.com');

function die(msg) {
  console.error(msg);
  process.exit(1);
}

async function pending() {
  const now = Date.now();
  // Searches left "running" by a run that died go back in the queue.
  const stale = await client.fetch(`*[_type == "mobbinQuery" && status == "running" && dateTime(startedAt) < dateTime($cutoff)]._id`, {
    cutoff: new Date(now - STALE_MS).toISOString(),
  });
  for (const id of stale) await client.patch(id).set({ status: 'queued' }).commit();

  const queued = await client.fetch(
    `*[_type == "mobbinQuery" && status == "queued"] | order(requestedAt asc)[0...$n]{ _id, query, platform, "exclude": results[].mobbinId }`,
    { n: MAX_PER_RUN },
  );
  const startedAt = new Date().toISOString();
  for (const q of queued) await client.patch(q._id).set({ status: 'running', startedAt }).commit();
  console.log(
    JSON.stringify(
      queued.map((q) => ({
        id: q._id,
        query: q.query,
        platform: q.platform === 'ios' ? 'ios' : 'web',
        limit: RESULTS_PER_SEARCH,
        exclude_screen_ids: (q.exclude ?? []).filter(Boolean),
      })),
      null,
      2,
    ),
  );
}

async function download(url) {
  let current = new URL(url);
  for (let hop = 0; hop < 5; hop++) {
    if (current.protocol !== 'https:' || !isMobbinHost(current.hostname)) throw new Error(`Not a Mobbin image: ${current.hostname}`);
    const res = await fetch(current, { redirect: 'manual', signal: AbortSignal.timeout(30_000) });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      current = new URL(res.headers.get('location'), current);
      continue;
    }
    if (!res.ok) throw new Error(`Image fetch failed (${res.status})`);
    const type = (res.headers.get('content-type') || '').split(';')[0];
    if (!type.startsWith('image/')) throw new Error(`Not an image (${type})`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_IMAGE_BYTES) throw new Error('Image too large');
    return { buf, type };
  }
  throw new Error('Too many redirects');
}

async function ingest(id, file) {
  if (!ID_RE.test(id ?? '')) die('Bad search id');
  const doc = await client.fetch(`*[_id == $id][0]{ _id, "have": results[].mobbinId }`, { id });
  if (!doc) die('Search not found');
  const parsed = JSON.parse(readFileSync(file, 'utf8'));
  const screens = Array.isArray(parsed) ? parsed : parsed.screens ?? [];
  const have = new Set(doc.have ?? []);

  const results = [];
  const failures = [];
  for (const s of screens) {
    if (!s?.id || have.has(s.id) || !s.image_url) continue;
    try {
      const { buf, type } = await download(s.image_url);
      const ext = type.split('/')[1] || 'webp';
      const asset = await client.assets.upload('image', buf, {
        filename: `${(s.app_name || 'mobbin').replace(/[^\w.-]+/g, '-')}-${s.id}.${ext}`,
        contentType: type,
      });
      let mobbinUrl = s.mobbin_url || `https://mobbin.com/screens/${s.id}`;
      try {
        const u = new URL(mobbinUrl);
        if (isMobbinHost(u.hostname)) {
          u.search = '';
          mobbinUrl = u.toString();
        }
      } catch {}
      results.push({
        _key: randomUUID().replace(/-/g, '').slice(0, 12),
        _type: 'mobbinResult',
        mobbinId: String(s.id),
        appName: s.app_name || 'Unknown app',
        platform: s.platform === 'ios' ? 'ios' : 'web',
        mobbinUrl,
        image: { _type: 'image', asset: { _type: 'reference', _ref: asset._id } },
      });
      have.add(s.id);
    } catch (e) {
      failures.push(`${s.id}: ${e.message}`);
    }
  }

  await client
    .patch(id)
    .setIfMissing({ results: [] })
    .append('results', results)
    .set({
      status: 'done',
      completedAt: new Date().toISOString(),
      error: results.length === 0 && failures.length ? `Could not save images (${failures.length})` : '',
    })
    .commit();
  console.log(JSON.stringify({ saved: results.length, skipped: screens.length - results.length - failures.length, failed: failures }));
}

async function fail(id, message) {
  if (!ID_RE.test(id ?? '')) die('Bad search id');
  await client
    .patch(id)
    .set({ status: 'failed', error: String(message || 'Search failed').slice(0, 300), completedAt: new Date().toISOString() })
    .commit();
  console.log('ok');
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'pending') await pending();
else if (cmd === 'ingest') await ingest(args[0], args[1]);
else if (cmd === 'fail') await fail(args[0], args.slice(1).join(' '));
else die('Usage: mobbin-bridge.mjs pending | ingest <id> <file.json> | fail <id> <message>');
