import 'server-only';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/**
 * Fetch a user-supplied URL without letting it reach private networks.
 * Only http(s), standard ports, public IPs; every redirect hop is re-checked,
 * responses are size-capped and time-limited.
 *
 * Residual risk: DNS can change between the check and the connection (rebinding).
 * The routes using this are behind the owner's session, which keeps that acceptable.
 */

const MAX_REDIRECTS = 5;
const DEFAULT_TIMEOUT_MS = 12_000;

export class UnsafeUrlError extends Error {}

function ipv4ToInt(ip: string) {
  return ip.split('.').reduce((acc, o) => (acc << 8) + Number(o), 0) >>> 0;
}

function inCidr(ip: string, base: string, bits: number) {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

const BLOCKED_V4: [string, number][] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

export function isPublicIp(ip: string): boolean {
  if (isIP(ip) === 4) return !BLOCKED_V4.some(([b, n]) => inCidr(ip, b, n));
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPublicIp(mapped[1]);
    if (v === '::' || v === '::1') return false;
    if (/^f[cd]/.test(v)) return false; // unique local
    if (/^fe[89ab]/.test(v)) return false; // link-local
    if (v.startsWith('ff')) return false; // multicast
    if (v.startsWith('2001:db8')) return false; // documentation
    if (v.startsWith('64:ff9b:')) return false; // NAT64 can map to private v4
    return true;
  }
  return false;
}

export async function assertPublicUrl(raw: string | URL): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeUrlError('Not a valid URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new UnsafeUrlError('Only http and https links');
  if (url.username || url.password) throw new UnsafeUrlError('Links with credentials are not allowed');
  if (url.port && url.port !== '80' && url.port !== '443') throw new UnsafeUrlError('Non-standard ports are not allowed');

  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) {
    throw new UnsafeUrlError('Private hosts are not allowed');
  }
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true, verbatim: true }).catch(() => []);
  if (addresses.length === 0) throw new UnsafeUrlError('Could not resolve that host');
  if (!addresses.every((a) => isPublicIp(a.address))) throw new UnsafeUrlError('Private addresses are not allowed');
  return url;
}

export type SafeResponse = {
  url: string;
  status: number;
  contentType: string;
  body: Buffer;
};

export async function safeFetch(
  raw: string,
  {
    maxBytes,
    accept,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    headers = {},
  }: { maxBytes: number; accept?: string; timeoutMs?: number; headers?: Record<string, string> },
): Promise<SafeResponse> {
  const deadline = AbortSignal.timeout(timeoutMs);
  let current = await assertPublicUrl(raw);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(current, {
      redirect: 'manual',
      signal: deadline,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
        Accept: accept ?? '*/*',
        'Accept-Language': 'en',
        ...headers,
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      await res.body?.cancel();
      if (!location) throw new Error(`Redirect without a location (${res.status})`);
      current = await assertPublicUrl(new URL(location, current));
      continue;
    }

    const declared = Number(res.headers.get('content-length') || 0);
    if (declared > maxBytes) {
      await res.body?.cancel();
      throw new Error('Response is too large');
    }

    const chunks: Uint8Array[] = [];
    let size = 0;
    if (res.body) {
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) {
          await reader.cancel();
          throw new Error('Response is too large');
        }
        chunks.push(value);
      }
    }

    return {
      url: current.toString(),
      status: res.status,
      contentType: res.headers.get('content-type') || '',
      body: Buffer.concat(chunks),
    };
  }
  throw new Error('Too many redirects');
}
