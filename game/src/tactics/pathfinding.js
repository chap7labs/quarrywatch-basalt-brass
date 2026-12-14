/**
 * Grid pathfinding and movement range calculation respecting elevation steps and obstacles.
 */

import { CARDINAL_DIRS, getElevation, getTerrain, inBounds } from './gridMath.js';

const IMPASSABLE_TERRAIN = new Set(['chasm', 'half_cover', 'full_cover', 'keg']);

export function tileKey(col, row) {
  return `${col},${row}`;
}

export function isTilePassable(col, row, map, units = [], ignoreUnitId = null) {
  if (!inBounds(col, row)) return false;
  const elev = getElevation(map, col, row);
  const terrain = getTerrain(map, col, row);
  if (elev < 0 || IMPASSABLE_TERRAIN.has(terrain)) return false;
  for (const u of units) {
    if (!u.alive || u.id === ignoreUnitId) continue;
    if (u.col === col && u.row === row) return false;
  }
  return true;
}

/**
 * Computes all tiles reachable by `unit` within `unit.move` steps.
 * Returns a Map<"col,row", { col, row, cost, parentKey }>.
 */
export function computeMoveRange(unit, map, units = []) {
  const visited = new Map();
  const startKey = tileKey(unit.col, unit.row);
  visited.set(startKey, { col: unit.col, row: unit.row, cost: 0, parentKey: null });
  if ((unit.statuses?.pinned ?? 0) > 0 || unit.move <= 0) return visited;

  const queue = [{ col: unit.col, row: unit.row, cost: 0 }];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.cost >= unit.move) continue;
    const curElev = getElevation(map, cur.col, cur.row);
    const curKey = tileKey(cur.col, cur.row);

    for (const dir of CARDINAL_DIRS) {
      const nc = cur.col + dir.col;
      const nr = cur.row + dir.row;
      if (!isTilePassable(nc, nr, map, units, unit.id)) continue;

      const nextElev = getElevation(map, nc, nr);
      if (Math.abs(nextElev - curElev) > 1) continue;

      const nKey = tileKey(nc, nr);
      const nextCost = cur.cost + 1;
      const prev = visited.get(nKey);
      if (!prev || nextCost < prev.cost) {
        visited.set(nKey, { col: nc, row: nr, cost: nextCost, parentKey: curKey });
        queue.push({ col: nc, row: nr, cost: nextCost });
      }
    }
  }
  return visited;
}

/**
 * Reconstructs path [{ col, row }, ...] from unit's start tile to (targetCol, targetRow).
 */
export function reconstructPath(rangeMap, targetCol, targetRow) {
  const endKey = tileKey(targetCol, targetRow);
  if (!rangeMap.has(endKey)) return [];
  const path = [];
  let cursor = rangeMap.get(endKey);
  while (cursor) {
    path.push({ col: cursor.col, row: cursor.row });
    cursor = cursor.parentKey ? rangeMap.get(cursor.parentKey) : null;
  }
  path.reverse();
  return path;
}
