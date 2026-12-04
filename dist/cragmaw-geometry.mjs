/**
 * Cragmaw Hideout authored geometry. The printed grid is 165 px squares offset (-7,-13) from the
 * 4937 × 3439 art. Zones are authored in those printed cells but resolved through pixel polygons,
 * so they stay in the right place whichever grid alignment a scene is using.
 */

import { regionCells } from "./encounters.mjs";
import { cellAt } from "./map-grid.mjs";
import { mapFloor } from "./map-walls.mjs";
import { keyAt } from "./combat.mjs";
import { lowerGroundAt } from "./elevation.mjs";

export const PRINTED_SIZE = 165;
export const PRINTED_OFFSET_X = -7;
export const PRINTED_OFFSET_Y = -13;
const REFERENCE_WIDTH = 4937;
const REFERENCE_HEIGHT = 3439;

function projectPrintedPoint(map,[x,y]) {
  return [x*(map.width ?? REFERENCE_WIDTH)/REFERENCE_WIDTH,
    y*(map.height ?? REFERENCE_HEIGHT)/REFERENCE_HEIGHT];
}

/** Pixel rectangle covering printed cells c0..c1 × r0..r1 (inclusive). */
export function printedRect(c0, r0, c1, r1) {
  const left = PRINTED_OFFSET_X + PRINTED_SIZE * c0;
  const right = PRINTED_OFFSET_X + PRINTED_SIZE * (c1 + 1);
  const top = PRINTED_OFFSET_Y + PRINTED_SIZE * r0;
  const bottom = PRINTED_OFFSET_Y + PRINTED_SIZE * (r1 + 1);
  return [[left, top], [right, top], [right, bottom], [left, bottom]];
}

/** Map cell under the centre of a printed cell. */
export function printedCell(map, col, row) {
  return cellAt(map,...projectPrintedPoint(map,[
    PRINTED_OFFSET_X+PRINTED_SIZE*(col+0.5),
    PRINTED_OFFSET_Y+PRINTED_SIZE*(row+0.5),
  ]));
}

/**
 * Standable map cells for a zone described as `{row: [firstCol, lastCol]}` in printed cells.
 * Walls and anything standing on raised ground (>= `maxGroundFt`) are left out.
 */
export function zoneCells(map, battle, rows, { maxGroundFt = Infinity } = {}) {
  const found = new Map();
  for (const [row, [from, to]] of Object.entries(rows)) {
    const points=printedRect(from,Number(row),to,Number(row)).map(point=>projectPrintedPoint(map,point));
    for (const cell of regionCells(map,{points})) {
      const key = keyAt(cell.x, cell.y);
      if (found.has(key)) continue;
      if (!mapFloor(map, cell.x, cell.y, battle) || battle?.terrain?.[key] === "wall") continue;
      if (lowerGroundAt(battle, cell.x, cell.y) >= maxGroundFt) continue;
      found.set(key, cell);
    }
  }
  return [...found.values()];
}
