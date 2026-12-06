import { NextRequest, NextResponse } from 'next/server';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { getSession } from '@/app/lib/auth/server';

export const runtime = 'nodejs';

/**
 * Issues short-lived tokens so large files (over Vercel's 4.5 MB request limit) can go
 * straight from the browser to a private Vercel Blob. The save route copies them into
 * Sanity and deletes the blob; a 1-day TTL cleans up anything abandoned.
 */
export async function POST(req: NextRequest) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: 'Large uploads are not set up (no Blob store)' }, { status: 503 });
  }
  const body = (await req.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async () => {
        if (!(await getSession())) throw new Error('Unauthorized');
        return {
          allowedContentTypes: ['image/*', 'video/mp4', 'video/quicktime', 'video/webm', 'application/pdf'],
          maximumSizeInBytes: 250 * 1024 * 1024,
          addRandomSuffix: true,
          ttlDays: 1,
        };
      },
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Upload failed' }, { status: 400 });
  }
}
