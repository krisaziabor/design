import { after, NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/server';
import { FILING_TIMEOUT_MS, finishCapture, getCaptureDoc, retryFiling } from '@/app/lib/captures';
import { DOC_ID_RE } from '@/app/lib/ingest/unlink';
import { RESOURCE_GROUPS } from '@/app/lib/library-types';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';
export const maxDuration = 120;

type Params = { params: Promise<{ id: string }> };
const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
const notFound = () => NextResponse.json({ error: 'It’s no longer in Review' }, { status: 404 });

/**
 * PATCH { title?, filing?, note?, removed? } → edit something waiting for review. Types and
 * Collections are checked when it's added. `removed: false` brings back what you removed.
 */
export async function PATCH(req: NextRequest, { params }: Params) {
  if (!(await getSession())) return unauthorized();
  const doc = await getCaptureDoc((await params).id);
  if (!doc) return notFound();
  const body = await req.json().catch(() => ({}));
  const set: Record<string, unknown> = {};
  const unset: string[] = [];

  if (typeof body.title === 'string' && body.title.trim()) {
    set.title = body.title.trim().slice(0, 200);
    set.touched = true;
  }
  if (body.filing && typeof body.filing === 'object') {
    const f = body.filing as Record<string, unknown>;
    set.section = f.section === 'resources' ? 'resources' : 'library';
    if (typeof f.typeId === 'string' && DOC_ID_RE.test(f.typeId)) set.typeId = f.typeId;
    else unset.push('typeId');
    if (RESOURCE_GROUPS.includes(f.resourceGroup as (typeof RESOURCE_GROUPS)[number])) set.resourceGroup = f.resourceGroup;
    else unset.push('resourceGroup');
    const ids = Array.isArray(f.collectionIds) ? f.collectionIds : [];
    set.collectionIds = [...new Set(ids.filter((c): c is string => typeof c === 'string' && DOC_ID_RE.test(c)))].slice(0, 12);
    set.touched = true;
  }
  if (typeof body.note === 'string') {
    const note = body.note.trim().slice(0, 4000);
    if (note) set.note = note;
    else unset.push('note');
  }
  if (body.removed === true) set.removedAt = new Date().toISOString();
  if (body.removed === false) unset.push('removedAt');

  if (!Object.keys(set).length && !unset.length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
  await writeClient.patch(doc._id).set(set).unset(unset).commit();
  return NextResponse.json({ ok: true });
}

/** POST → pick up filing that was cut off. Does nothing while it's still going, or once it's done. */
export async function POST(_req: NextRequest, { params }: Params) {
  if (!(await getSession())) return unauthorized();
  const doc = await getCaptureDoc((await params).id);
  if (!doc) return notFound();
  const since = Date.parse(doc.filingSince ?? doc.capturedAt);
  if (doc.status !== 'filing' || Date.now() - since < FILING_TIMEOUT_MS) return NextResponse.json({ ok: true, started: false });
  await writeClient.patch(doc._id).set({ filingSince: new Date().toISOString() }).commit();
  // One that was being tried again already has everything but its filing.
  after(() => (doc.filingFailed ? retryFiling([doc._id]) : finishCapture(doc._id)));
  return NextResponse.json({ ok: true, started: true });
}
