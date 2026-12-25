/**
 * Whether an address looks like it's on the open web, from its name alone (safe to use in
 * a browser). Work tools, routers and local servers don't: nothing from those is saved.
 * The server also looks the name up; see assertPublicUrl in ingest/safe-fetch.ts.
 */
export function looksPublic(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  if (u.port && u.port !== '80' && u.port !== '443') return false;
  const host = u.hostname.toLowerCase();
  if (!host.includes('.') || host.startsWith('[') || /^[\d.]+$/.test(host)) return false;
  return !/\.(local|localhost|internal|intranet|corp|home|lan|test|private)$/.test(host);
}
