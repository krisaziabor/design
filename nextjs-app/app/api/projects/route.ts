import { NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/server';
import { client } from '@/sanity/lib/client';

export async function GET() {
  if (!(await getSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const projects = await client.fetch('*[_type == "project"]{_id, name}');
    return NextResponse.json({ projects });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
} 