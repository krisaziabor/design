/**
 * Lets Node's own test runner load the site's code: finds "@/…" and extensionless imports,
 * and swaps the few modules that need Next or Sanity running for stand-ins. Nothing here
 * touches the network.
 */
import { registerHooks } from 'node:module';
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const support = (f) => pathToFileURL(path.join(import.meta.dirname, f)).href;

const STAND_INS = {
  'server-only': support('empty.mjs'),
  'next/headers': support('next-headers.mjs'),
  'next/cache': support('next-cache.mjs'),
  '@/sanity/lib/write-client': support('sanity.mjs'),
  '@/sanity/lib/client-no-cdn': support('sanity.mjs'),
  '@/sanity/lib/client': support('sanity.mjs'),
};
/** Packages whose subpaths Next resolves but plain Node wants spelled out. */
const NEXT = { 'next/server': 'next/server.js', 'next/navigation': 'next/navigation.js' };

function onDisk(file) {
  for (const f of [file, `${file}.ts`, `${file}.tsx`, path.join(file, 'index.ts')]) if (existsSync(f) && statSync(f).isFile()) return pathToFileURL(f).href;
  return null;
}

registerHooks({
  resolve(specifier, context, next) {
    if (STAND_INS[specifier]) return { url: STAND_INS[specifier], shortCircuit: true };
    if (NEXT[specifier]) return next(NEXT[specifier], context);
    const file = specifier.startsWith('@/')
      ? path.join(root, specifier.slice(2))
      : /^\.\.?\//.test(specifier) && context.parentURL?.startsWith('file:') && !context.parentURL.includes('/node_modules/')
        ? path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier)
        : null;
    const url = file && onDisk(file);
    return url ? { url, shortCircuit: true } : next(specifier, context);
  },
});

Object.assign(process.env, {
  AUTH_SECRET: 'a-secret-only-the-tests-use-0123456789',
  AUTH_EMAIL: 'owner@example.com',
  NEXT_PUBLIC_SANITY_PROJECT_ID: 'test',
  NEXT_PUBLIC_SANITY_DATASET: 'test',
  ANTHROPIC_API_KEY: 'test',
});
globalThis.fetch = async (url) => {
  throw new Error(`A test tried to reach ${url}`);
};
