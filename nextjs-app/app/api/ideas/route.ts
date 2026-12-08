import { NextRequest, NextResponse } from 'next/server';
import { uuid } from '@sanity/uuid';
import { getSession } from '@/app/lib/auth/server';
import { getIdeas, IDEA_KINDS, type IdeaKind } from '@/app/lib/ideas';
import { DOC_ID_RE } from '@/app/lib/ingest/unlink';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

async function isIdea(id: unknown) {
  if (typeof id !== 'string' || !DOC_ID_RE.test(id)) return false;
  return Boolean(await writeClient.fetch(`*[_type == "idea" && _id == $id][0]._id`, { id }));
}

/** GET → every idea, open first. */
export async function GET() {
  if (!(await getSession())) return unauthorized();
  return NextResponse.json({ ideas: await getIdeas() }, { headers: { 'Cache-Control': 'no-store' } });
}

/** POST { text, kind?, page? } → saves an idea. */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
  if (!text) return NextResponse.json({ error: 'Write something first' }, { status: 400 });
  const kind: IdeaKind = IDEA_KINDS.includes(body.kind) ? body.kind : 'feature';
  const page = typeof body.page === 'string' && body.page.startsWith('/') ? body.page.slice(0, 300) : null;
  const id = `idea-${uuid()}`;
  await writeClient.create({ _id: id, _type: 'idea', text, kind, ...(page ? { page } : {}), status: 'open', createdAt: new Date().toISOString() });
  return NextResponse.json({ id });
}

/** PATCH { id, status?, text?, kind? } → open / doing (in progress) / done, or edits. */
export async function PATCH(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const body = await req.json().catch(() => ({}));
  if (!(await isIdea(body.id))) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  if (body.status === 'done') {
    set.status = 'done';
    set.doneAt = new Date().toISOString();
  } else if (body.status === 'open' || body.status === 'doing') {
    set.status = body.status;
    unset.push('doneAt');
  }
  if (typeof body.text === 'string' && body.text.trim()) set.text = body.text.trim().slice(0, 4000);
  if (IDEA_KINDS.includes(body.kind)) set.kind = body.kind;
  if (!Object.keys(set).length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
  let p = writeClient.patch(body.id as string).set(set);
  if (unset.length) p = p.unset(unset);
  await p.commit();
  return NextResponse.json({ ok: true });
}

/** DELETE { id } */
export async function DELETE(req: NextRequest) {
  if (!(await getSession())) return unauthorized();
  const body = await req.json().catch(() => ({}));
  if (!(await isIdea(body.id))) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  await writeClient.delete(body.id as string);
  return NextResponse.json({ ok: true });
}
