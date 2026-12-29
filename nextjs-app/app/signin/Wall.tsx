import type { CSSProperties } from 'react';
import { GAP, type WallTileData } from './wall-layout';
import { OPENING } from './opening';
import { WallTile, type WallSource } from './WallTile';

/** On a phone the wall is a strip: designs starting further down than this (in column widths) are out of sight, so they aren't loaded. */
const PHONE_DEPTH = 4;

/** A column's width, from the wall's own width. */
export const columnWidth = (n: number) => `calc((100cqw - ${(n - 1) * GAP}px) / ${n})`;

/** Every design with its place: `above` is the height of what's over it, in column widths. */
export function placed<T extends WallTileData>(columns: T[][]) {
  return columns.flatMap((col, column) => {
    let above = 0;
    return col.map((design, row) => {
      const p = { design, column, row, above };
      above += 1 / design.aspect;
      return p;
    });
  });
}

export const slot = (p: { column: number; row: number; above: number }): CSSProperties => ({
  left: `calc(var(--col) * ${p.column} + ${p.column * GAP}px)`,
  top: `calc(var(--col) * ${p.above} + ${p.row * GAP}px)`,
  width: 'var(--col)',
});

/** The wall's box: beside the form on a computer, a strip above it on a phone or tablet (under 1024px), where three columns beside it would be too narrow. Fades into the page at the bottom. */
export const WALL_FRAME =
  'h-[40dvh] w-full shrink-0 p-3 [container-type:inline-size] [mask-image:linear-gradient(to_bottom,black_62%,transparent)] lg:sticky lg:top-0 md:h-[50dvh] lg:h-dvh lg:w-auto lg:min-w-0 lg:flex-1 lg:shrink';

/** A wall of chosen designs. Pictures and silent video only: nothing says what they are or where they're from. */
export function Wall({ columns, opening, source }: { columns: WallTileData[][]; opening: boolean; source?: WallSource }) {
  const tiles = placed(columns);
  const order = [...tiles].sort((a, b) => a.above - b.above);
  return (
    <div aria-hidden className={`overflow-hidden ${WALL_FRAME}`}>
      <div className="relative" style={{ '--col': columnWidth(columns.length) } as CSSProperties}>
        {tiles.map((t) => (
          <div key={`${t.column}-${t.row}`} className={`absolute ${t.above >= PHONE_DEPTH ? 'hidden lg:block' : ''}`} style={slot(t)}>
            <WallTile design={t.design} turn={opening ? OPENING.firstDesign + order.indexOf(t) * OPENING.between : 0} source={source} />
          </div>
        ))}
      </div>
    </div>
  );
}
