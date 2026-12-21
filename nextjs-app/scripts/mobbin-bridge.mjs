#!/usr/bin/env node
// Mobbin bridge. Run by the hourly cloud scheduled task, which has the Mobbin
// connector (see mobbin-bridge-task.md). Claude does the searching and judging; this script does the Sanity side.
//
//   node scripts/mobbin-bridge.mjs pending                                # claim queued searches → JSON
//   node scripts/mobbin-bridge.mjs progress <briefId> <searchKey> <found> # Mobbin returned <found> screens; reviewing
//   node scripts/mobbin-bridge.mjs ingest <briefId> <searchKey> <file>    # save one search's screens
//   node scripts/mobbin-bridge.mjs fail <briefId> <searchKey> "<message>" # mark one search as failed
//   node scripts/mobbin-bridge.mjs summarize <briefId> <file>             # save "what was found" text
//
// The ingest file is the search_screens result ({ "screens": [...] }) with two optional
// additions from Claude: "notes": { "<screen id>": "why it fits the brief" } and
// "skip": ["<screen id>", ...] for screens that don't serve the brief.
//
// Reads Sanity settings from the environment, or nextjs-app/.env locally (needs a token with write access).
// In the cloud task there is no token variable: the environment's network secret adds it to Sanity requests.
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

const MAX_PER_RUN = 6;
const RESULTS_PER_SEARCH = 15;
// Only Mobbin searches belong to this task; Are.na and museum searches run on the site.
const MOBBIN = 'coalesce(source, "mobbin") == "mobbin"';
const STALE_MS = 20 * 60 * 1000;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const ID_RE = /^mobbinBrief-[a-f0-9-]{36}$/;
const KEY_RE = /^[A-Za-z0-9]{6,32}$/;

const isMobbinHost = (h) => h === 'mobbin.com' || h.endsWith('.mobbin.com');
const newKey = () => randomUUID().replace(/-/g, '').slice(0, 12);
const at = (key, field) => `searches[_key=="${key}"].${field}`;
const event = (text, searchKey) => ({
  _key: newKey(),
  _type: 'mobbinEvent',
  at: new Date().toISOString(),
  text: String(text).slice(0, 300),
  ...(searchKey ? { searchKey } : {}),
});
const quote = (q) => `“${String(q).slice(0, 80)}”`;
/** Patch with an activity line appended, so the web page can show what's happening. */
const withEvent = (patch, text, searchKey) => patch.setIfMissing({ events: [] }).append('events', [event(text, searchKey)]);

function die(msg) {
  console.error(msg);
  process.exit(1);
}

function checkIds(briefId, key) {
  if (!ID_RE.test(briefId ?? '')) die('Bad brief id');
  if (key !== undefined && !KEY_RE.test(key ?? '')) die('Bad search key');
}

async function pending() {
  // Searches left "running" by a run that died go back in the queue.
  const cutoff = new Date(Date.now() - STALE_MS).toISOString();
  const stale = await client.fetch(
    `*[_type == "mobbinBrief" && count(searches[${MOBBIN} && status == "running" && dateTime(startedAt) < dateTime($cutoff)]) > 0]{
      _id, "keys": searches[${MOBBIN} && status == "running" && dateTime(startedAt) < dateTime($cutoff)]._key }`,
    { cutoff },
  );
  for (const b of stale) {
    const set = Object.fromEntries(b.keys.map((k) => [at(k, 'status'), 'queued']));
    await client.patch(b._id).set(set).commit();
  }

  const briefs = await client.fetch(
    `*[_type == "mobbinBrief" && count(searches[${MOBBIN} && status == "queued"]) > 0]{
      _id, title, brief, "exclude": results[].mobbinId,
      "turns": turns[]{ _key, text },
      "queued": searches[${MOBBIN} && status == "queued"]{ _key, query, platform, why, trait, turnKey, requestedAt }
    }`,
  );
  const jobs = briefs
    .flatMap((b) => b.queued.map((s) => ({ b, s })))
    .sort((x, y) => String(x.s.requestedAt ?? '').localeCompare(String(y.s.requestedAt ?? '')))
    .slice(0, MAX_PER_RUN);

  const startedAt = new Date().toISOString();
  const byBrief = new Map();
  for (const { b, s } of jobs) byBrief.set(b._id, [...(byBrief.get(b._id) ?? []), s._key]);
  for (const [id, keys] of byBrief) {
    const set = {};
    for (const k of keys) {
      set[at(k, 'status')] = 'running';
      set[at(k, 'stage')] = 'searching';
      set[at(k, 'startedAt')] = startedAt;
    }
    const n = keys.length;
    await withEvent(client.patch(id).set(set), `Picked up ${n} Mobbin ${n === 1 ? 'search' : 'searches'}`).commit();
  }

  console.log(
    JSON.stringify(
      jobs.map(({ b, s }) => ({
        brief_id: b._id,
        search_key: s._key,
        brief_title: b.title ?? '',
        brief: b.brief ?? '',
        query: s.query,
        platform: s.platform === 'ios' ? 'ios' : 'web',
        // A “Go further” search follows one trait of the reference; judge its screens on that.
        why: s.trait ? `Follows this trait of the reference: ${s.trait}. ${s.why ?? ''}`.trim() : s.why ?? '',
        follow_up: s.turnKey ? (b.turns ?? []).find((t) => t._key === s.turnKey)?.text ?? '' : '',
        limit: RESULTS_PER_SEARCH,
        exclude_screen_ids: (b.exclude ?? []).filter(Boolean),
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

/** True when you pressed Stop in the web app; the task should then move on to the next search. */
async function isStopped(briefId, key) {
  const status = await client.fetch(`*[_type == "mobbinBrief" && _id == $id][0].searches[_key == $key][0].status`, { id: briefId, key });
  return status === 'stopped' || status == null;
}

const STOPPED = JSON.stringify({ stopped: true, note: 'Stopped from the web app. Skip this search and go on to the next one.' });

async function check(briefId, key) {
  checkIds(briefId, key);
  console.log((await isStopped(briefId, key)) ? STOPPED : JSON.stringify({ stopped: false }));
}

async function progress(briefId, key, found) {
  checkIds(briefId, key);
  if (await isStopped(briefId, key)) return console.log(STOPPED);
  const n = Math.max(0, Number.parseInt(found, 10) || 0);
  const q = await client.fetch(`*[_type == "mobbinBrief" && _id == $id][0].searches[_key == $key][0].query`, { id: briefId, key });
  if (!q) die('Search not found');
  await withEvent(
    client.patch(briefId).set({ [at(key, 'stage')]: 'reviewing', [at(key, 'found')]: n }),
    `Found ${n} ${n === 1 ? 'screen' : 'screens'} for ${quote(q)}; reviewing them against the brief`,
    key,
  ).commit();
  console.log('ok');
}

async function ingest(briefId, key, file) {
  checkIds(briefId, key);
  const doc = await client.fetch(
    `*[_type == "mobbinBrief" && _id == $id][0]{ _id, "have": results[].mobbinId, "search": searches[_key == $key][0]{ _key, query } }`,
    { id: briefId, key },
  );
  if (!doc) die('Brief not found');
  if (!doc.search) die('Search not found');
  if (await isStopped(briefId, key)) return console.log(STOPPED);
  const parsed = JSON.parse(readFileSync(file, 'utf8'));
  const screens = Array.isArray(parsed) ? parsed : parsed.screens ?? [];
  const notes = parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {};
  const skip = new Set(Array.isArray(parsed.skip) ? parsed.skip.map(String) : []);
  const have = new Set(doc.have ?? []);

  const keep = screens.filter((s) => s?.id && s.image_url && !have.has(String(s.id)) && !skip.has(String(s.id)));
  const skipped = screens.filter((s) => s?.id && skip.has(String(s.id))).length;
  await client
    .patch(briefId)
    .set({ [at(key, 'stage')]: 'saving', [at(key, 'found')]: screens.length, [at(key, 'kept')]: 0, [at(key, 'skipped')]: skipped })
    .commit();

  // One screen at a time, so the page fills in as they land.
  let saved = 0;
  const failures = [];
  for (const s of keep) {
    if (await isStopped(briefId, key)) {
      console.log(JSON.stringify({ stopped: true, saved, note: 'Stopped from the web app partway through. Go on to the next search.' }));
      return;
    }
    const sid = String(s.id);
    try {
      const { buf, type } = await download(s.image_url);
      const ext = type.split('/')[1] || 'webp';
      const asset = await client.assets.upload('image', buf, {
        filename: `${(s.app_name || 'mobbin').replace(/[^\w.-]+/g, '-')}-${sid}.${ext}`,
        contentType: type,
      });
      let mobbinUrl = s.mobbin_url || `https://mobbin.com/screens/${sid}`;
      try {
        const u = new URL(mobbinUrl);
        if (isMobbinHost(u.hostname)) {
          u.search = '';
          mobbinUrl = u.toString();
        }
      } catch {}
      const raw = notes[sid] ?? s.note;
      const note = typeof raw === 'string' ? raw.trim().slice(0, 240) : '';
      saved++;
      await client
        .patch(briefId)
        .setIfMissing({ results: [] })
        .append('results', [
          {
            _key: newKey(),
            _type: 'mobbinResult',
            searchKey: key,
            mobbinId: sid,
            appName: s.app_name || 'Unknown app',
            platform: s.platform === 'ios' ? 'ios' : 'web',
            mobbinUrl,
            ...(note ? { note } : {}),
            image: { _type: 'image', asset: { _type: 'reference', _ref: asset._id } },
          },
        ])
        .set({ [at(key, 'kept')]: saved })
        .commit();
      have.add(sid);
    } catch (e) {
      failures.push(`${sid}: ${e.message}`);
    }
  }

  const parts = [`Saved ${saved} ${saved === 1 ? 'screen' : 'screens'} from ${quote(doc.search.query)}`];
  if (skipped) parts.push(`set aside ${skipped} that didn’t fit`);
  if (failures.length) parts.push(`${failures.length} couldn’t be downloaded`);
  await withEvent(
    client.patch(briefId).set({
      [at(key, 'status')]: 'done',
      [at(key, 'completedAt')]: new Date().toISOString(),
      [at(key, 'error')]: saved === 0 && failures.length ? `Could not save images (${failures.length})` : '',
    }),
    parts.join(', '),
    key,
  ).commit();
  await client.patch(briefId).unset([at(key, 'stage')]).commit();
  console.log(JSON.stringify({ saved, skipped, failed: failures }));
}

async function fail(briefId, key, message) {
  checkIds(briefId, key);
  if (await isStopped(briefId, key)) return console.log(STOPPED);
  const q = await client.fetch(`*[_type == "mobbinBrief" && _id == $id][0].searches[_key == $key][0].query`, { id: briefId, key });
  const msg = String(message || 'Search failed').slice(0, 300);
  await withEvent(
    client
      .patch(briefId)
      .set({ [at(key, 'status')]: 'failed', [at(key, 'error')]: msg, [at(key, 'completedAt')]: new Date().toISOString() })
      .unset([at(key, 'stage')]),
    `Couldn’t run ${quote(q ?? 'search')}: ${msg}`,
    key,
  ).commit();
  console.log('ok');
}

async function summarize(briefId, file) {
  checkIds(briefId);
  const text = readFileSync(file, 'utf8').trim().slice(0, 1500);
  if (!text) die('Empty summary');
  await withEvent(client.patch(briefId).set({ summary: text }), 'Wrote a summary of what turned up').commit();
  console.log('ok');
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'pending') await pending();
else if (cmd === 'check') await check(args[0], args[1]);
else if (cmd === 'progress') await progress(args[0], args[1], args[2]);
else if (cmd === 'ingest') await ingest(args[0], args[1], args[2]);
else if (cmd === 'fail') await fail(args[0], args[1], args.slice(2).join(' '));
else if (cmd === 'summarize') await summarize(args[0], args[1]);
else die('Usage: mobbin-bridge.mjs pending | check <briefId> <searchKey> | progress <briefId> <searchKey> <found> | ingest <briefId> <searchKey> <file> | fail <briefId> <searchKey> <message> | summarize <briefId> <file>');
