import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { uuid } from '@sanity/uuid';
import { getSession } from '@/app/lib/auth/server';
import { writeClient } from '@/sanity/lib/write-client';

export const runtime = 'nodejs';

const ID_RE = /^mobbinFolder-[a-f0-9-]{36}$/;
const nameOf = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 60) : '');

/** POST { name } → new folder. */
export async function POST(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const name = nameOf((await req.json().catch(() => ({}))).name);
  if (!name) return NextResponse.json({ error: 'A name is required' }, { status: 400 });
  const id = `mobbinFolder-${uuid()}`;
  await writeClient.create({ _id: id, _type: 'mobbinFolder', name });
  revalidateTag('mobbin');
  return NextResponse.json({ folder: { id, name } });
}

/** PATCH { id, name } → rename. */
export async function PATCH(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const name = nameOf(body.name);
  if (!ID_RE.test(body.id) || !name) return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  await writeClient.patch(body.id).set({ name }).commit();
  revalidateTag('mobbin');
  return NextResponse.json({ ok: true });
}

/** DELETE { id } → removes the folder; its searches move back to Recent. */
export async function DELETE(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (!ID_RE.test(body.id)) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const ids = await writeClient.fetch<string[]>(`*[_type == "mobbinQuery" && folder._ref == $id]._id`, { id: body.id });
  const tx = writeClient.transaction();
  for (const q of ids) tx.patch(q, (p) => p.unset(['folder']));
  tx.delete(body.id);
  await tx.commit();
  revalidateTag('mobbin');
  return NextResponse.json({ ok: true });
}
