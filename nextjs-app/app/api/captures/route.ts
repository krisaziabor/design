import { after, NextRequest, NextResponse } from 'next/server';
import { del } from '@vercel/blob';
import { getSession } from '@/app/lib/auth/server';
import { CAPTURE_KINDS, type CaptureKind } from '@/app/lib/capture-types';
import { CAPTURE_ID_RE, finishCapture, getCaptureCount, getCaptures, purgeRemoved, type CaptureDoc } from '@/app/lib/captures';
import { getAccessCount } from '@/app/lib/share';
import { fileToMedia, IMAGE_ASSET_TYPES, readBlob, uploadAsset } from '@/app/lib/ingest/media';
import { hostOf, tidyTitle } from '@/app/lib/ingest/metadata';
import { assertPublicUrl, UnsafeUrlError } from '@/app/lib/ingest/safe-fetch';
import { looksPublic } from '@/app/lib/public-host';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';
/** Long enough to copy a video and have it filed after answering. */
export const maxDuration = 120;

const NO_STORE = { headers: { 'Cache-Control': 'no-store' } };
const bad = (error: string, status = 400, code?: string) => NextResponse.json({ error, code }, { status });
const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const link = (v: unknown) => (typeof v === 'string' && /^https?:\/\//i.test(v) && v.length <= 4096 ? v : undefined);

/** GET → what's waiting for review, newest first. ?count → just how many, and when the newest came in, and the same for people asking to see something shared. */
export async function GET(req: NextRequest) {
  if (!(await getSession())) return bad('Unauthorized', 401);
  if (req.nextUrl.searchParams.has('count')) {
    const [captures, access] = await Promise.all([getCaptureCount(), getAccessCount()]);
    return NextResponse.json({ ...captures, access }, NO_STORE);
  }
  after(() => purgeRemoved().catch((e) => console.error('purge captures', e)));
  return NextResponse.json({ captures: await getCaptures() }, NO_STORE);
}

/**
 * POST from the Chrome extension → puts something in the review queue. multipart/form-data:
 *  payload: JSON { id, kind, url, title, siteName?, description?, mediaUrl?, posterUrl?, linked?, original?, blobUrl? }
 *  picture: the picture itself (`original`), or what it looked like on screen (a big one comes as blobUrl).
 *           Not for a link: its preview image (`mediaUrl`) is copied afterwards.
 * Answers as soon as it's safe in the queue; copying the original and filing it carry on
 * afterwards. The extension makes the id, so sending the same thing again changes nothing.
 */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return bad('Unauthorized', 401);

  let form: FormData;
  let p: Record<string, unknown>;
  try {
    form = await req.formData();
    p = JSON.parse(String(form.get('payload') ?? '{}'));
  } catch {
    return bad('Upload was too large or malformed');
  }

  const id = `capture.${p.id}`;
  if (!CAPTURE_ID_RE.test(id)) return bad('Bad id');
  if (!CAPTURE_KINDS.includes(p.kind as CaptureKind)) return bad('Bad kind');
  const url = link(p.url);
  if (!url) return bad('A link is required');
  try {
    if (!looksPublic(url)) throw new UnsafeUrlError();
    await assertPublicUrl(url);
  } catch {
    return bad('That page isn’t on the open web, so nothing from it was saved', 422, 'private');
  }

  // Already here (or already added): the first try got through and only its answer was lost.
  const known = await writeClient.fetch<boolean>(`count(*[_id in [$id, $added]]) > 0`, { id, added: String(p.id) });
  if (known) return NextResponse.json({ id, count: (await getCaptureCount()).count }, NO_STORE);

  try {
    const blobUrl = str(p.blobUrl, 2048);
    const picture = (await fileToMedia(form.get('picture') as File | null)) ?? (blobUrl ? await readBlob(blobUrl) : null);
    if (!picture && p.kind !== 'link') return bad('The picture didn’t arrive');
    if (picture && !IMAGE_ASSET_TYPES.has(picture.contentType)) return bad(`Unsupported file type (${picture.contentType})`, 415, 'refused');

    const image = picture ? await uploadAsset('image', { ...picture, filename: `capture.${picture.contentType.split('/')[1].replace('svg+xml', 'svg')}` }) : undefined;
    const siteName = str(p.siteName, 200);
    const now = new Date().toISOString();
    const doc: CaptureDoc = {
      _id: id,
      _type: 'capture',
      kind: p.kind as CaptureKind,
      url: url.slice(0, 2048),
      title: tidyTitle(str(p.title, 300) ?? hostOf(url), siteName ?? null),
      description: str(p.description, 1000),
      siteName,
      image,
      mediaUrl: link(p.mediaUrl),
      posterUrl: link(p.posterUrl),
      linked: p.linked === true || undefined,
      original: p.original === true || undefined,
      status: 'filing',
      filingSince: now,
      capturedAt: now,
    };
    await writeClient.createIfNotExists(doc);
    if (blobUrl) await del(blobUrl).catch(() => {});
    after(() => finishCapture(id));
    return NextResponse.json({ id, count: (await getCaptureCount()).count }, NO_STORE);
  } catch (e) {
    console.error('capture', e);
    return bad('Couldn’t save that', 500);
  }
}
