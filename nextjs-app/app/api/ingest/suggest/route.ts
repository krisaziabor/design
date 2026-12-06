import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { getSession } from '@/app/lib/auth/server';
import { fetchMedia } from '@/app/lib/ingest/metadata';
import { isSuggestConfigured, suggestFiling, SuggestRefusedError, type SuggestInput } from '@/app/lib/ingest/suggest';
import { getTaxonomy } from '@/app/lib/ingest/taxonomy';

export const runtime = 'nodejs';
export const maxDuration = 60;

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
const MAX_IMAGE_BYTES = 3.5 * 1024 * 1024;

const str = (v: unknown, max = 2000) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** POST item details (+ an image) → a suggested Type, Collections and title. */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!isSuggestConfigured()) return NextResponse.json({ error: 'not-configured' }, { status: 503 });

  const body = await req.json().catch(() => ({}));
  let image: SuggestInput['image'] = null;

  const dataUrl = str(body.imageData, 6_000_000);
  const m = dataUrl?.match(/^data:(image\/[a-z+]+);base64,([A-Za-z0-9+/=]+)$/);
  if (m && IMAGE_TYPES.has(m[1]) && m[2].length * 0.75 <= MAX_IMAGE_BYTES) {
    image = { mediaType: m[1] as NonNullable<SuggestInput['image']>['mediaType'], data: m[2] };
  } else if (str(body.imageUrl)) {
    const got = await fetchMedia(str(body.imageUrl)!, 'image', MAX_IMAGE_BYTES);
    if (got && IMAGE_TYPES.has(got.contentType)) {
      image = { mediaType: got.contentType as NonNullable<SuggestInput['image']>['mediaType'], data: got.buffer.toString('base64') };
    }
  }

  const input: SuggestInput = {
    title: str(body.title, 300) ?? '',
    url: str(body.url),
    host: str(body.host, 200),
    siteName: str(body.siteName, 200),
    author: str(body.author, 200),
    description: str(body.description),
    fileName: str(body.fileName, 300),
    mediaKind: str(body.mediaKind, 20) ?? 'link',
    addedFrom: body.addedFrom === 'resources' ? 'resources' : null,
    image,
  };

  try {
    const { types, collections } = await getTaxonomy();
    const s = await suggestFiling(input, types, collections);
    const type = types.find((t) => t.slug === s.typeSlug);
    const collectionIds = s.collectionSlugs
      .map((slug) => collections.find((c) => c.slug === slug)?.id)
      .filter((id): id is string => Boolean(id));
    return NextResponse.json({
      suggestion: {
        section: s.section,
        typeId: type?.id ?? null,
        resourceGroup: s.resourceGroup,
        collectionIds,
        title: s.title,
        reason: s.reason,
      },
    });
  } catch (e) {
    if (e instanceof SuggestRefusedError) return NextResponse.json({ error: e.message }, { status: 422 });
    if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ error: 'Claude is busy, try again' }, { status: 429 });
    if (e instanceof Anthropic.AuthenticationError) return NextResponse.json({ error: 'not-configured' }, { status: 503 });
    if (e instanceof Anthropic.APIError) return NextResponse.json({ error: `Claude error (${e.status})` }, { status: 502 });
    return NextResponse.json({ error: 'Could not file this item' }, { status: 500 });
  }
}
