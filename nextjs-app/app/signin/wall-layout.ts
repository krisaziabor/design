/** How the designs are laid out on the sign-in wall. Shared by the page itself and /signin/arrange. */

export type WallDesign = {
  id: string;
  title: string;
  /** The still picture (a video's cover). */
  file: string;
  aspect: number;
  /** The video to play over it, if it has one. */
  video?: string;
  /** Where you put it. Without one it's dealt to the shortest column. */
  place?: { column: number; row: number };
};

/** What a visitor's browser is told: no title, no id. */
export type WallTileData = Pick<WallDesign, 'file' | 'aspect' | 'video'> & { id?: string; title?: string };

export const COLUMNS = 3;
/** Between designs, in px. */
export const GAP = 12;

/** Placed designs where you put them, then the rest, each at the foot of the shortest column. */
export function toColumns(designs: WallDesign[]): WallDesign[][] {
  const n = Math.min(COLUMNS, designs.length);
  const cols = Array.from({ length: n }, () => [] as WallDesign[]);
  if (!n) return cols;
  designs
    .filter((d) => d.place)
    .sort((a, b) => a.place!.row - b.place!.row)
    .forEach((d) => cols[Math.min(d.place!.column, n - 1)].push(d));
  const height = (c: WallDesign[]) => c.reduce((h, d) => h + 1 / d.aspect, 0);
  designs
    .filter((d) => !d.place)
    .forEach((d) => cols.reduce((a, b) => (height(b) < height(a) ? b : a)).push(d));
  return cols;
}
