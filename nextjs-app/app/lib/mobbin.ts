import 'server-only';
import { clientNoCdn } from '@/sanity/lib/client-no-cdn';
import type { MobbinBrief, MobbinData, MobbinStatus } from './mobbin-types';

const QUERY = `{
  "briefs": *[_type == "mobbinBrief"] | order(coalesce(requestedAt, _createdAt) desc) {
    _id, _createdAt, title, brief, platform, summary, pinned, "folderId": folder._ref, requestedAt,
    "turns": turns[]{ _key, text, at },
    "events": events[]{ _key, at, text, searchKey },
    "searches": searches[]{ _key, turnKey, query, platform, why, status, stage, found, kept, skipped, error, requestedAt, startedAt, completedAt },
    "results": results[]{ _key, searchKey, mobbinId, appName, platform, mobbinUrl, note, "imageRef": image.asset._ref, "savedElementId": savedElement._ref }
  },
  "folders": *[_type == "mobbinFolder"] | order(lower(name) asc) { _id, name }
}`;

function media(ref: string | null | undefined, params: string) {
  const m = ref?.match(/^image-([A-Za-z0-9]+)-(\d+)x(\d+)-([a-z0-9]+)$/);
  if (!m) return null;
  const [, hash, w, h, ext] = m;
  return { src: `/media/images/${hash}-${w}x${h}.${ext}${params ? `?${params}` : ''}`, aspect: Number(w) / Number(h) };
}

const STATUSES: MobbinStatus[] = ['queued', 'running', 'done', 'failed', 'stopped'];
const platformOf = (p: unknown) => (p === 'ios' ? 'ios' : 'web');

export async function getMobbinData(): Promise<MobbinData> {
  const raw = await clientNoCdn.fetch(QUERY, {}, { next: { revalidate: 0, tags: ['mobbin'] } });
  return {
    briefs: raw.briefs.map(
      (b: any): MobbinBrief => ({
        id: b._id,
        title: b.title || b.brief?.slice(0, 60) || 'Untitled brief',
        brief: b.brief ?? '',
        platform: b.platform === 'ios' || b.platform === 'web' ? b.platform : 'any',
        summary: b.summary || null,
        pinned: Boolean(b.pinned),
        folderId: b.folderId ?? null,
        requestedAt: b.requestedAt ?? null,
        createdAt: b._createdAt ?? null,
        turns: (b.turns ?? []).map((t: any) => ({ key: t._key, text: t.text ?? '', at: t.at ?? null })),
        events: (b.events ?? [])
          .filter((e: any) => e.at && e.text)
          .map((e: any) => ({ key: e._key, at: e.at, text: e.text, searchKey: e.searchKey ?? null })),
        searches: (b.searches ?? []).map((s: any) => ({
          key: s._key,
          turnKey: s.turnKey ?? null,
          query: s.query ?? '',
          platform: platformOf(s.platform),
          why: s.why || null,
          status: STATUSES.includes(s.status) ? s.status : 'queued',
          stage: ['searching', 'reviewing', 'saving'].includes(s.stage) ? s.stage : null,
          found: typeof s.found === 'number' ? s.found : null,
          kept: typeof s.kept === 'number' ? s.kept : null,
          skipped: typeof s.skipped === 'number' ? s.skipped : null,
          error: s.error || null,
          requestedAt: s.requestedAt ?? null,
          startedAt: s.startedAt ?? null,
          completedAt: s.completedAt ?? null,
        })),
        results: (b.results ?? []).map((r: any) => {
          const thumb = media(r.imageRef, 'w=1200&auto=format&q=85');
          return {
            key: r._key,
            searchKey: r.searchKey ?? null,
            mobbinId: r.mobbinId,
            appName: r.appName ?? 'Unknown app',
            platform: platformOf(r.platform),
            mobbinUrl: r.mobbinUrl,
            note: r.note || null,
            thumb: thumb?.src ?? null,
            // The original file: Mobbin's images are already compressed, so re-encoding them shows.
            full: media(r.imageRef, '')?.src ?? null,
            aspect: thumb?.aspect ?? null,
            savedElementId: r.savedElementId ?? null,
          };
        }),
      }),
    ),
    folders: raw.folders.map((f: any) => ({ id: f._id, name: f.name })),
  };
}
