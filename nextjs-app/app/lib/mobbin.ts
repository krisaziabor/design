import 'server-only';
import { clientNoCdn } from '@/sanity/lib/client-no-cdn';
import { RESEARCH_SOURCES, sourceOf, type MobbinBrief, type MobbinData, type MobbinStatus } from './mobbin-types';

const QUERY = `{
  "briefs": *[_type == "mobbinBrief"] | order(coalesce(requestedAt, _createdAt) desc) {
    _id, _createdAt, title, brief, platform, summary, sources, pinned,
    "from": fromNotes[]{ _key, itemId, noteKey, "snapshot": snapshot.asset._ref },
    "feedback": feedback[]{ _key, turnKey, rating, text, at }, "folderId": folder._ref, requestedAt,
    "turns": turns[]{ _key, text, at },
    "events": events[]{ _key, at, text, searchKey },
    "searches": searches[]{ _key, source, turnKey, query, platform, why, trait, leap, status, stage, found, kept, skipped, takeaway, error, requestedAt, startedAt, completedAt },
    "results": results[]{ _key, searchKey, source, sourceUrl, context, maker, mobbinId, appName, platform, mobbinUrl, note, "imageRef": image.asset._ref, "savedElementId": savedElement->_id }
  },
  "started": *[_type == "elements" && _id in *[_type == "mobbinBrief"].fromNotes[].itemId]{
    _id, fileName, url, "image": coalesce(image.asset._ref, thumbnail.asset._ref), "notes": comments[defined(snapshot)]{ _key, "ref": snapshot.asset._ref }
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
  const started = new Map<string, any>((raw.started ?? []).map((e: any) => [e._id, e]));
  return {
    briefs: raw.briefs.map(
      (b: any): MobbinBrief => ({
        id: b._id,
        title: b.title || b.brief?.slice(0, 60) || 'Untitled brief',
        brief: b.brief ?? '',
        platform: b.platform === 'ios' || b.platform === 'web' ? b.platform : 'any',
        summary: b.summary || null,
        // Briefs from before Are.na were Mobbin-only.
        sources: Array.isArray(b.sources) ? RESEARCH_SOURCES.filter((s) => b.sources.includes(s)) : ['mobbin'],
        feedback: (b.feedback ?? [])
          .filter((f: any) => f.rating && f.at)
          .map((f: any) => ({ key: f._key, turnKey: f.turnKey ?? null, rating: f.rating, text: f.text || null, at: f.at })),
        from: (b.from ?? []).flatMap((f: any) => {
          const item = started.get(f.itemId);
          const area = f.snapshot ?? item?.notes?.find((n: any) => n._key === f.noteKey)?.ref;
          const pic = media(area ?? item?.image, 'w=480&auto=format&q=82');
          if (!pic) return [];
          const title = item?.fileName?.replace(/\.[a-z0-9]{2,5}$/i, '') || item?.url || 'Untitled';
          return [{ key: f._key, itemId: item ? f.itemId : null, title, src: pic.src, aspect: pic.aspect, area: Boolean(area) }];
        }),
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
          source: sourceOf(s.source),
          turnKey: s.turnKey ?? null,
          query: s.query ?? '',
          platform: platformOf(s.platform),
          why: s.why || null,
          trait: s.trait || null,
          leap: Boolean(s.leap),
          status: STATUSES.includes(s.status) ? s.status : 'queued',
          stage: ['searching', 'reviewing', 'saving'].includes(s.stage) ? s.stage : null,
          found: typeof s.found === 'number' ? s.found : null,
          kept: typeof s.kept === 'number' ? s.kept : null,
          skipped: typeof s.skipped === 'number' ? s.skipped : null,
          takeaway: s.takeaway || null,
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
            source: sourceOf(r.source),
            sourceUrl: r.sourceUrl || null,
            context: r.context || null,
            maker: r.maker || null,
            mobbinId: r.mobbinId,
            appName: r.appName ?? 'Unknown app',
            platform: platformOf(r.platform),
            mobbinUrl: r.mobbinUrl || null,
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
