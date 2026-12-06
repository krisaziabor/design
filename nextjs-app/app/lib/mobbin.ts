import 'server-only';
import { clientNoCdn } from '@/sanity/lib/client-no-cdn';
import type { MobbinData, MobbinQuery } from './mobbin-types';

const QUERY = `{
  "queries": *[_type == "mobbinQuery"] | order(coalesce(requestedAt, _createdAt) desc) {
    _id, query, platform, status, error, pinned, "folderId": folder._ref, requestedAt, completedAt,
    "results": results[]{ _key, mobbinId, appName, platform, mobbinUrl, "imageRef": image.asset._ref, "savedElementId": savedElement._ref }
  },
  "folders": *[_type == "mobbinFolder"] | order(lower(name) asc) { _id, name }
}`;

function media(ref: string | null | undefined, params: string) {
  const m = ref?.match(/^image-([A-Za-z0-9]+)-(\d+)x(\d+)-([a-z0-9]+)$/);
  if (!m) return null;
  const [, hash, w, h, ext] = m;
  return { src: `/media/images/${hash}-${w}x${h}.${ext}?${params}`, aspect: Number(w) / Number(h) };
}

export async function getMobbinData(): Promise<MobbinData> {
  const raw = await clientNoCdn.fetch(QUERY, {}, { next: { revalidate: 0, tags: ['mobbin'] } });
  return {
    queries: raw.queries.map(
      (q: any): MobbinQuery => ({
        id: q._id,
        query: q.query,
        platform: q.platform === 'ios' ? 'ios' : 'web',
        status: q.status ?? 'queued',
        error: q.error ?? null,
        pinned: Boolean(q.pinned),
        folderId: q.folderId ?? null,
        requestedAt: q.requestedAt ?? null,
        completedAt: q.completedAt ?? null,
        results: (q.results ?? []).map((r: any) => {
          const thumb = media(r.imageRef, 'w=720&auto=format&q=75');
          return {
            key: r._key,
            mobbinId: r.mobbinId,
            appName: r.appName ?? 'Unknown app',
            platform: r.platform === 'ios' ? 'ios' : 'web',
            mobbinUrl: r.mobbinUrl,
            thumb: thumb?.src ?? null,
            full: media(r.imageRef, 'auto=format')?.src ?? null,
            aspect: thumb?.aspect ?? null,
            savedElementId: r.savedElementId ?? null,
          };
        }),
      }),
    ),
    folders: raw.folders.map((f: any) => ({ id: f._id, name: f.name })),
  };
}
