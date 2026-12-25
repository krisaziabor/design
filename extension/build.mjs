/**
 * Builds the Chrome extension.
 *
 *   node extension/build.mjs                      → the zip people download from Review
 *   node extension/build.mjs --dev <url> <folder> → an unzipped copy that talks to <url>
 *
 * To release a change: raise "version" in manifest.json, run this, and commit the zip and
 * nextjs-app/app/lib/extension.ts with it. Review then offers the new version.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, '../nextjs-app');
const dev = process.argv[2] === '--dev';
const LIBRARY = dev ? process.argv[3] : 'https://library.krisaziabor.com';
if (!/^https?:\/\/[^/]+$/.test(LIBRARY ?? '') || (dev && !process.argv[4])) throw new Error('Usage: build.mjs [--dev <url without a path> <folder>]');

const work = dev ? null : mkdtempSync(join(tmpdir(), 'library-extension-'));
const out = dev ? resolve(process.argv[4]) : join(work, 'Library extension');
mkdirSync(join(out, 'fonts'), { recursive: true });

await build({
  entryPoints: ['worker', 'picker', 'site'].map((f) => join(here, `src/${f}.js`)),
  outdir: out,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'chrome120',
  loader: { '.css': 'text' },
  define: { LIBRARY: JSON.stringify(LIBRARY), DEV: String(dev) },
  minify: !dev,
  legalComments: 'none',
  logLevel: 'warning',
});

const manifest = readFileSync(join(here, 'manifest.json'), 'utf8');
const { version } = JSON.parse(manifest);
writeFileSync(join(out, 'manifest.json'), manifest.replaceAll('__LIBRARY__', LIBRARY));
cpSync(join(here, 'icons'), join(out, 'icons'), { recursive: true });
cpSync(join(site, 'public/fonts/DieGrotesk-A-Regular.woff2'), join(out, 'fonts/DieGrotesk-A-Regular.woff2'));

if (dev) console.log(`Built ${version} for ${LIBRARY} in ${out}`);
else {
  // The same input makes the same zip, so rebuilding without a change leaves nothing to commit.
  const walk = (d) => readdirSync(d).sort().flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  const files = walk(out);
  for (const f of files) utimesSync(f, 1e9, 1e9);
  const zip = join(site, 'public/library-extension.zip');
  rmSync(zip, { force: true });
  execFileSync('zip', ['-X', '-q', '-D', zip, ...files.map((f) => f.slice(work.length + 1))], { cwd: work, env: { ...process.env, TZ: 'UTC' } });
  rmSync(work, { recursive: true });
  const ts = join(site, 'app/lib/extension.ts');
  writeFileSync(ts, readFileSync(ts, 'utf8').replace(/version: '[^']*'/, `version: '${version}'`));
  console.log(`Built ${version} → nextjs-app/public/library-extension.zip (${Math.round(statSync(zip).size / 1024)} KB)`);
}
