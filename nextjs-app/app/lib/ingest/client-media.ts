'use client';

/** Browser-side helpers for the Add flow: previews for Claude and video posters. */

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read image'));
    img.src = src;
  });
}

function drawScaled(source: CanvasImageSource, w: number, h: number, max: number) {
  const scale = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** A JPEG data URL, at most `max` px on the long side, for Claude to look at. */
export async function previewDataUrl(src: string, max = 1024): Promise<string | null> {
  try {
    const img = await loadImage(src);
    return drawScaled(img, img.naturalWidth, img.naturalHeight, max).toDataURL('image/jpeg', 0.82);
  } catch {
    return null;
  }
}

/** A frame from a local video (10% in), as a JPEG blob for the grid thumbnail. */
export function videoPoster(objectUrl: string, max = 2560): Promise<Blob | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const done = (b: Blob | null) => {
      video.removeAttribute('src');
      video.load();
      resolve(b);
    };
    const timer = window.setTimeout(() => done(null), 8000);
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(1.5, (video.duration || 1) * 0.1);
    };
    video.onseeked = () => {
      window.clearTimeout(timer);
      if (!video.videoWidth) return done(null);
      drawScaled(video, video.videoWidth, video.videoHeight, max).toBlob((b) => done(b), 'image/jpeg', 0.92);
    };
    video.onerror = () => {
      window.clearTimeout(timer);
      done(null);
    };
    video.src = objectUrl;
  });
}

/** One look at a picture the browser can draw but Claude can't read as it is (an SVG, a GIF), as a JPEG data URL. */
export const stillFrom = (src: string) => previewDataUrl(src, 768);

const FRAME_WAIT_MS = 15_000;

/**
 * A few frames spread through a video, as small JPEG data URLs, and a larger early one when
 * it needs a cover. Reads only the parts it needs. Empty when this browser can't play it.
 */
export async function videoFrames(src: string, count: number, wantCover: boolean): Promise<{ frames: string[]; cover?: string }> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const wait = (event: string, start: () => void) =>
    new Promise<void>((resolve, reject) => {
      const end = (fn: () => void) => () => {
        window.clearTimeout(timer);
        video.removeEventListener(event, ok);
        video.removeEventListener('error', bad);
        fn();
      };
      const ok = end(resolve);
      const bad = end(() => reject(new Error('Can’t play it')));
      const timer = window.setTimeout(bad, FRAME_WAIT_MS);
      video.addEventListener(event, ok);
      video.addEventListener('error', bad);
      start();
    });

  const frames: string[] = [];
  let cover: string | undefined;
  try {
    await wait('loadeddata', () => (video.src = src));
    const { videoWidth: w, videoHeight: h } = video;
    if (!w) return { frames };
    const length = Number.isFinite(video.duration) ? video.duration : 0;
    // Very short, or no length given: the first frame is all there is to go by.
    const times = length > 0.5 ? Array.from({ length: count }, (_, i) => length * (0.06 + (0.86 * i) / Math.max(1, count - 1))) : [0];
    for (const t of times) {
      if (t > 0) await wait('seeked', () => (video.currentTime = t));
      if (wantCover && !cover) cover = drawScaled(video, w, h, 1600).toDataURL('image/jpeg', 0.85);
      frames.push(drawScaled(video, w, h, 512).toDataURL('image/jpeg', 0.75));
    }
  } catch {
    // Whatever was taken before it stopped is still worth having.
  } finally {
    video.removeAttribute('src');
    video.load();
  }
  return { frames, cover };
}

export function mediaKindOf(file: File): 'image' | 'gif' | 'video' | 'pdf' | 'other' {
  if (file.type === 'image/gif') return 'gif';
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  if (file.type === 'application/pdf') return 'pdf';
  return 'other';
}

export const ACCEPTED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/svg+xml',
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'application/pdf',
];

/** Vercel rejects request bodies over 4.5 MB; leave room for the poster and form fields. */
export const DIRECT_UPLOAD_LIMIT = 3.8 * 1024 * 1024;

export function looksLikeUrl(text: string) {
  const t = text.trim();
  if (!t || /\s/.test(t) || t.length > 2048) return false;
  return /^https?:\/\/\S+\.\S+/i.test(t) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(t);
}
