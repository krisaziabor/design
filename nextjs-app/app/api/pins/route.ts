import { NextRequest, NextResponse } from 'next/server';
import { client } from '@/sanity/lib/client';
import { getSession, OWNER_ID } from '@/app/lib/auth/server';

const MAX_PINS = 5;
const DOC_ID = `userPins-${OWNER_ID}`;

export async function GET() {
  try {
    if (!(await getSession())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const doc =
      (await client.getDocument(DOC_ID)) ??
      // Pins saved before the Clerk removal were keyed by Clerk user id; fall back to the latest one.
      (await client.fetch(`*[_type == "userPins"] | order(_updatedAt desc)[0]`));
    const pinnedIds = Array.isArray(doc?.pinnedIds) ? doc.pinnedIds : [];
    return NextResponse.json({ pinnedIds });
  } catch {
    return NextResponse.json({ pinnedIds: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!(await getSession())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = await req.json();
    const pinnedIds: string[] = (Array.isArray(body.pinnedIds) ? body.pinnedIds : [])
      .filter((id: unknown): id is string => typeof id === 'string')
      .slice(0, MAX_PINS);
    try {
      await client.createOrReplace({
        _id: DOC_ID,
        _type: 'userPins',
        userId: OWNER_ID,
        pinnedIds,
      });
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 500 });
    }
    return NextResponse.json({ pinnedIds });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
