/**
 * Browser-side Sanity reads, proxied through the authenticated /api/sanity/query route.
 * Drop-in for the `.fetch(query, params)` calls client components used to make directly.
 */
async function proxiedFetch<T = any>(query: string, params: Record<string, unknown> = {}, fresh = false): Promise<T> {
  const res = await fetch('/api/sanity/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, params, fresh }),
    credentials: 'same-origin',
  });
  if (res.status === 401 && typeof window !== 'undefined') {
    window.location.href = `/signin?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Sanity query failed (${res.status})`);
  return data.result as T;
}

/** CDN-cached reads (fast; may lag a minute behind new uploads). */
export const browserClient = {
  fetch: <T = any>(query: string, params?: Record<string, unknown>) => proxiedFetch<T>(query, params, false),
};

/** Uncached reads (always fresh). */
export const browserClientFresh = {
  fetch: <T = any>(query: string, params?: Record<string, unknown>) => proxiedFetch<T>(query, params, true),
};
