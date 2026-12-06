import type { LibraryItem } from '@/app/lib/library-types';

/** Full-resolution PNG for an item: Sanity converts image assets server-side; anything else goes through a canvas. */
function pngSource(item: LibraryItem): string | null {
  if (!item.thumb) return null;
  if (item.resizable) {
    const base = item.thumb.split('?')[0];
    return `${base}?w=2400&fit=max&fm=png`;
  }
  return item.thumb;
}

async function toPng(blob: Blob): Promise<Blob> {
  if (blob.type === 'image/png') return blob;
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    // SVGs may report no intrinsic size; give them a sensible one, 2x for crispness.
    const scale = blob.type === 'image/svg+xml' ? 2 : 1;
    const w = (img.naturalWidth || 1200) * scale;
    const h = (img.naturalHeight || 900) * scale;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/png'),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Put the item's image on the clipboard as PNG (pastes straight into Figma).
 * The ClipboardItem is created synchronously so Safari keeps the user gesture.
 */
export async function copyImageAsPng(item: LibraryItem): Promise<void> {
  const src = pngSource(item);
  if (!src) throw new Error('This item has no image to copy.');
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    throw new Error('Image copy isn’t supported in this browser.');
  }
  const blob = fetch(src, { credentials: 'same-origin' })
    .then((r) => {
      if (!r.ok) throw new Error(`Couldn’t load image (${r.status}).`);
      return r.blob();
    })
    .then(toPng);
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}

export function itemLink(item: LibraryItem): string {
  return item.url || `${window.location.origin}/elements/${item.id}`;
}
