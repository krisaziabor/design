import 'server-only';
import { get } from '@vercel/blob';
import { writeClient } from '@/sanity/lib/write-client';

/** Files on their way into Sanity, shared by the Add tray and the review queue. */

const MAX_UPLOAD_BYTES = 250 * 1024 * 1024;
export const MAX_REMOTE_IMAGE = 25 * 1024 * 1024;

export const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'application/pdf': 'pdf',
};
export const IMAGE_ASSET_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/svg+xml']);

export type Media = { buffer: Buffer; contentType: string; filename: string };

/** A large upload that went through Vercel Blob. Null when it isn't one of ours, or is gone. */
export async function readBlob(url: string): Promise<Media | null> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || !u.hostname.endsWith('.blob.vercel-storage.com')) return null;
  const got = await get(url, { access: 'private' });
  if (!got || !got.stream) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = got.stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_UPLOAD_BYTES) throw new Error('File is too large');
    chunks.push(value);
  }
  return {
    buffer: Buffer.concat(chunks),
    contentType: got.blob.contentType ?? 'application/octet-stream',
    filename: decodeURIComponent(u.pathname.split('/').pop() || 'upload'),
  };
}

export async function fileToMedia(f: File | null): Promise<Media | null> {
  if (!f || typeof f === 'string' || f.size === 0) return null;
  return { buffer: Buffer.from(await f.arrayBuffer()), contentType: f.type || 'application/octet-stream', filename: f.name };
}

export type AssetField = { _type: 'image' | 'file'; asset: { _type: 'reference'; _ref: string } };

export async function uploadAsset(kind: 'image' | 'file', m: Media): Promise<AssetField> {
  const asset = await writeClient.assets.upload(kind, m.buffer, { filename: m.filename, contentType: m.contentType });
  return { _type: kind, asset: { _type: 'reference', _ref: asset._id } };
}
