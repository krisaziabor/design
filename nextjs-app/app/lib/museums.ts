import 'server-only';

/**
 * The open collections of three museums, searched together for Research: the Met, the
 * V&A and the Cleveland Museum of Art. None needs a key. The Met and Cleveland results
 * are limited to public-domain and CC0 images; the V&A's are for non-commercial use,
 * which each result says.
 */

const USER_AGENT = 'DesignLibrary/1.0 (private research tool)';

export type MuseumObject = {
  /** Unique across the three: "met-39799", "vam-O7351", "cma-1916.684". */
  id: string;
  title: string;
  maker: string | null;
  date: string | null;
  medium: string | null;
  /** A few hundred px, for Claude to look at. */
  preview: string;
  /** The one that's kept. */
  image: string;
  page: string;
  museum: string;
  terms: string;
};

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`${new URL(url).hostname} returned ${res.status}`);
  return (await res.json()) as T;
}

const clean = (s: unknown, max = 160) => (typeof s === 'string' ? s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, max) || null : null);
const known = (s: string | null) => (s && !/^(unknown|anonymous|unidentified)/i.test(s) ? s : null);

type MetObject = {
  objectID: number;
  isPublicDomain?: boolean;
  primaryImage?: string;
  primaryImageSmall?: string;
  title?: string;
  objectName?: string;
  artistDisplayName?: string;
  objectDate?: string;
  medium?: string;
  objectURL?: string;
};

async function met(query: string, max: number, have: Set<string>): Promise<MuseumObject[]> {
  // Search moved to v1.1 in October 2026; single objects are still under v1.
  const base = 'https://collectionapi.metmuseum.org/public/collection/v1';
  const { objectIDs } = await get<{ objectIDs: number[] | null }>(`${base}.1/search?hasImages=true&q=${encodeURIComponent(query)}&limit=100`);
  const ids = (objectIDs ?? []).filter((id) => !have.has(`met-${id}`));
  const out: MuseumObject[] = [];
  // Search gives only ids. Look objects up in small batches until there are enough with a free image.
  for (let i = 0; i < Math.min(ids.length, 36) && out.length < max; i += 12) {
    const batch = await Promise.all(ids.slice(i, i + 12).map((id) => get<MetObject>(`${base}/objects/${id}`).catch(() => null)));
    for (const a of batch) {
      if (!a?.isPublicDomain || !a.primaryImageSmall) continue;
      out.push({
        id: `met-${a.objectID}`,
        title: clean(a.title) ?? clean(a.objectName) ?? 'Untitled',
        maker: known(clean(a.artistDisplayName)),
        date: clean(a.objectDate, 60),
        medium: clean(a.medium),
        preview: a.primaryImageSmall,
        // The full file can be tens of megabytes; the small one is the fallback.
        image: a.primaryImage || a.primaryImageSmall,
        page: a.objectURL || `https://www.metmuseum.org/art/collection/search/${a.objectID}`,
        museum: 'The Met',
        terms: 'public domain',
      });
    }
  }
  return out.slice(0, max);
}

type VamRecord = {
  systemNumber: string;
  objectType?: string;
  _primaryTitle?: string;
  _primaryMaker?: { name?: string };
  _primaryDate?: string;
  _images?: { _iiif_image_base_url?: string };
};

async function vam(query: string, max: number, have: Set<string>): Promise<MuseumObject[]> {
  const d = await get<{ records?: VamRecord[] }>(
    `https://api.vam.ac.uk/v2/objects/search?q=${encodeURIComponent(query)}&images_exist=1&page_size=60`,
  );
  return (d.records ?? [])
    .filter((a) => a._images?._iiif_image_base_url && !have.has(`vam-${a.systemNumber}`))
    .slice(0, max)
    .map((a) => {
      const iiif = a._images!._iiif_image_base_url!;
      return {
        id: `vam-${a.systemNumber}`,
        title: clean(a._primaryTitle) ?? clean(a.objectType) ?? 'Untitled',
        maker: known(clean(a._primaryMaker?.name)),
        date: clean(a._primaryDate, 60),
        medium: clean(a.objectType),
        preview: `${iiif}full/!600,600/0/default.jpg`,
        image: `${iiif}full/!1600,1600/0/default.jpg`,
        page: `https://collections.vam.ac.uk/item/${a.systemNumber}/`,
        museum: 'V&A',
        terms: 'non-commercial use',
      };
    });
}

type CmaRecord = {
  accession_number: string;
  title?: string;
  creators?: { description?: string }[];
  creation_date?: string;
  technique?: string;
  url?: string;
  images?: { web?: { url?: string }; print?: { url?: string } };
};

async function cleveland(query: string, max: number, have: Set<string>): Promise<MuseumObject[]> {
  const d = await get<{ data?: CmaRecord[] }>(
    `https://openaccess-api.clevelandart.org/api/artworks/?q=${encodeURIComponent(query)}&cc0=1&has_image=1&limit=60`,
  );
  return (d.data ?? [])
    .filter((a) => a.images?.web?.url && !have.has(`cma-${a.accession_number}`))
    .slice(0, max)
    .map((a) => ({
      id: `cma-${a.accession_number}`,
      title: clean(a.title) ?? 'Untitled',
      // "Albrecht Dürer (German, 1471–1528)" → the name alone.
      maker: known(clean(a.creators?.[0]?.description?.replace(/\s*\(.*$/, ''))),
      date: clean(a.creation_date, 60),
      medium: clean(a.technique),
      preview: a.images!.web!.url!,
      image: a.images!.print?.url || a.images!.web!.url!,
      page: a.url || `https://www.clevelandart.org/art/${a.accession_number}`,
      museum: 'Cleveland Museum of Art',
      terms: 'CC0',
    }));
}

/**
 * Up to `max` objects across the three, taking turns so no one museum fills the list.
 * One museum being down doesn't matter; all three does.
 */
export async function searchMuseums(query: string, max: number, have: Set<string>) {
  const names = ['The Met', 'V&A', 'Cleveland Museum of Art'];
  const settled = await Promise.allSettled([met, vam, cleveland].map((find) => find(query, max, have)));
  const lists = settled.map((r) => (r.status === 'fulfilled' ? r.value : []));
  const down = names.filter((_, i) => settled[i].status === 'rejected');
  if (down.length === names.length) throw new Error('The museums didn’t answer. Try again in a minute.');
  const objects: MuseumObject[] = [];
  for (let i = 0; objects.length < max && lists.some((l) => i < l.length); i++) {
    for (const l of lists) if (l[i] && objects.length < max) objects.push(l[i]);
  }
  return { objects, down };
}

