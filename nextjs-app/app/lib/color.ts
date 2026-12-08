/**
 * Color helpers for notes and color search: hex parsing, perceptual distance (CIE Lab),
 * and a small palette from pixels (for "colors in this area").
 */

export type RGB = [number, number, number];

/** "#AbC", "abc", "#aabbcc" → "#aabbcc"; anything else → null. */
export function normalizeHex(input: string): string | null {
  const m = input.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(m)) return `#${m.replace(/./g, (c) => c + c)}`;
  if (/^[0-9a-f]{6}$/.test(m)) return `#${m}`;
  return null;
}

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

/** sRGB → CIE Lab (D65), so distances match how different colors look. */
export function rgbToLab([r, g, b]: RGB): RGB {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

const labCache = new Map<string, RGB>();
export function hexToLab(hex: string): RGB {
  let lab = labCache.get(hex);
  if (!lab) {
    lab = rgbToLab(hexToRgb(hex));
    labCache.set(hex, lab);
  }
  return lab;
}

/** CIE76 distance: under ~10 reads as "the same color", under ~20 as close. */
export function colorDistance(a: string, b: string) {
  const [l1, a1, b1] = hexToLab(a);
  const [l2, a2, b2] = hexToLab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/** Closest distance from a color to any of a list. */
export function nearest(hex: string, list: string[]) {
  let best = Infinity;
  for (const c of list) best = Math.min(best, colorDistance(hex, c));
  return best;
}

/**
 * The main colors in a block of RGBA pixels: bucket, rank by how much each covers, and
 * drop ones that look like a color already picked.
 */
export function paletteFromPixels(data: Uint8ClampedArray, count = 5): string[] {
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const e = buckets.get(key);
    if (e) {
      e.n++;
      e.r += r;
      e.g += g;
      e.b += b;
    } else buckets.set(key, { n: 1, r, g, b });
  }
  const ranked = [...buckets.values()].sort((a, b) => b.n - a.n);
  const out: string[] = [];
  for (const e of ranked) {
    const hex = rgbToHex([e.r / e.n, e.g / e.n, e.b / e.n]);
    if (out.every((c) => colorDistance(c, hex) > 12)) out.push(hex);
    if (out.length >= count) break;
  }
  return out;
}

/** Dark text on light colors, light text on dark ones. */
export function isLight(hex: string) {
  return hexToLab(hex)[0] > 62;
}
