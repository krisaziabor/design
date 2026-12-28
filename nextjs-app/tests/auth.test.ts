import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { NextRequest } from 'next/server';
import { SESSION_COOKIE, signMfaTicket, signSession, verifyMfaTicket, verifySession } from '@/app/lib/auth/session';
import { middleware } from '@/middleware';
import { seed, writes } from './support/sanity.mjs';

const OWNER = 'owner@example.com';
const visit = async (url: string, cookie?: string) =>
  middleware(new NextRequest(`https://library.test${url}`, cookie ? { headers: { cookie: `${SESSION_COOKIE}=${cookie}` } } : undefined));
const passed = (res: Response) => res.headers.get('x-middleware-next') === '1';

test('a session is good only if this site signed it, for this account, and it hasn’t run out', async (t) => {
  const token = await signSession(OWNER);
  assert.equal((await verifySession(token))?.sub, OWNER);

  const [body, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ sub: OWNER, iat: 0, exp: 9999999999 })).toString('base64url');
  assert.equal(await verifySession(`${forged}.${sig}`), null);
  assert.equal(await verifySession(body), null);
  assert.equal(await verifySession(''), null);
  assert.equal(await verifySession(await signSession('someone@example.com')), null);

  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 15 * 86400_000 });
  assert.equal(await verifySession(token), null);
});

test('getting the password right isn’t enough: the half-way ticket is no session', async () => {
  const ticket = await signMfaTicket(OWNER);
  assert.ok(await verifyMfaTicket(ticket));
  assert.equal(await verifySession(ticket), null);
  assert.equal(await verifyMfaTicket(await signSession(OWNER)), null);
});

test('signed out, only the sign-in page and share links open', async () => {
  for (const p of ['/', '/research', '/review', '/elements/abc', '/resources', '/ideas']) {
    const res = await visit(p);
    assert.equal(res.status, 307, p);
    assert.equal(new URL(res.headers.get('location')!).pathname, '/signin', p);
  }
  for (const p of ['/api/items/abc', '/api/share', '/api/share/requests', '/api/looks', '/api/search/smart']) assert.equal((await visit(p)).status, 401, p);
  assert.ok(!passed(await visit('/media/images/abc-1x1.jpg')));
  assert.ok(!passed(await visit('/', 'not.asession')));
  for (const p of ['/signin', '/robots.txt', '/s/sometoken']) assert.ok(passed(await visit(p)), p);
});

test('signed in, everything opens and nothing is kept by shared caches', async () => {
  const res = await visit('/research', await signSession(OWNER));
  assert.ok(passed(res));
  assert.match(res.headers.get('cache-control') ?? '', /private, no-store/);
});

/** Meant to work signed out. Anything new here should be a decision. */
/** `ingest/blob` checks inside its upload step; it has its own test below. */
const OPEN_ROUTES = new Set(['app/api/ingest/blob/route.ts', 'app/api/auth/login/route.ts', 'app/api/auth/logout/route.ts', 'app/api/draft-mode/enable/route.ts']);

test('every API route checks for a session itself, and does nothing without one', async () => {
  const root = path.resolve(import.meta.dirname, '..');
  const routes = readdirSync(path.join(root, 'app/api'), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('route.ts'))
    .map((f) => `app/api/${f}`)
    .filter((f) => !OPEN_ROUTES.has(f));
  assert.ok(routes.length > 25, `only found ${routes.length}`);
  seed();
  const answered: string[] = [];
  for (const file of routes) {
    const mod = await import(pathToFileURL(path.join(root, file)).href);
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      if (typeof mod[method] !== 'function') continue;
      const req = new NextRequest('https://library.test/api/x', method === 'GET' ? {} : { method, body: '{}' });
      const res: Response = await mod[method](req, { params: Promise.resolve({ id: 'x' }) });
      if (res.status !== 401) answered.push(`${method} ${file} → ${res.status}`);
    }
  }
  assert.deepEqual(answered, []);
  assert.deepEqual(writes, []);
});

test('a large upload gets no token without a session', async () => {
  process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_test_token';
  const { POST } = await import('@/app/api/ingest/blob/route');
  const ask = { type: 'blob.generate-client-token', payload: { pathname: 'a.mp4', callbackUrl: '', clientPayload: null, multipart: false } };
  const res = await POST(new NextRequest('https://library.test/api/ingest/blob', { method: 'POST', body: JSON.stringify(ask) }));
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'Unauthorized' });
});
