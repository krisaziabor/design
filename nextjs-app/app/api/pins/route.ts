import { NextRequest, NextResponse } from 'next/server';
import { getAuth } from '@clerk/nextjs/server';
import { client } from '@/sanity/lib/client';

const MAX_PINS = 5;
const DOC_ID_PREFIX = 'userPins-';

export async function GET(req: NextRequest) {
  try {
    const { userId } = getAuth(req);
    if (!userId) {
      return NextResponse.json({ pinnedIds: [] });
    }
    const docId = `${DOC_ID_PREFIX}${userId}`;
    const doc = await client.getDocument(docId);
    const pinnedIds = Array.isArray(doc?.pinnedIds) ? doc.pinnedIds : [];
    return NextResponse.json({ pinnedIds });
  } catch (err) {
    return NextResponse.json({ pinnedIds: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { userId } = getAuth(req);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = await req.json();
    let pinnedIds = Array.isArray(body.pinnedIds) ? body.pinnedIds : [];
    if (pinnedIds.length > MAX_PINS) {
      pinnedIds = pinnedIds.slice(0, MAX_PINS);
    }
    const docId = `${DOC_ID_PREFIX}${userId}`;
    try {
      await client.createOrReplace({
        _id: docId,
        _type: 'userPins',
        userId,
        pinnedIds,
      });
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 500 });
    }
    return NextResponse.json({ pinnedIds });
  } catch (err) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
