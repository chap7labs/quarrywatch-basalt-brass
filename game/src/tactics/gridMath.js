/**
 * Isometric grid projection, distance, line-of-sight, cover, elevation, and flanking math.
 */

export const GRID_SIZE = 10;

export const CARDINAL_DIRS = [
  { col: 1, row: 0 },
  { col: -1, row: 0 },
  { col: 0, row: 1 },
  { col: 0, row: -1 },
];

export function inBounds(col, row, size = GRID_SIZE) {
  return col >= 0 && col < size && row >= 0 && row < size;
}

export function manhattan(a, b) {
  return Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
}

export function chebyshev(a, b) {
  return Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));
}

export function getElevation(map, col, row) {
  if (!inBounds(col, row)) return -1;
  return map.elevation[row][col];
}

export function getTerrain(map, col, row) {
  if (!inBounds(col, row)) return 'chasm';
  return map.terrain[row][col];
}

/**
 * Projects grid coordinates (col, row, elev) to canvas pixel coordinates.
 */
export function gridToScreen(col, row, elev = 0, camera = {}) {
  const tileW = camera.tileW ?? 76;
  const tileH = camera.tileH ?? 38;
  const elevStep = camera.elevStep ?? 18;
  const zoom = camera.zoom ?? 1;
  const originX = camera.originX ?? 640;
  const originY = camera.originY ?? 190;

  const visualElev = Math.max(0, elev);
  const x = originX + (col - row) * (tileW * 0.5) * zoom;
  const y = originY + (col + row) * (tileH * 0.5) * zoom - visualElev * elevStep * zoom;
  return { x, y };
}

/**
 * Inverse-projects canvas pixel coordinates to the topmost matching grid tile.
 */
export function screenToGrid(px, py, mapData, camera = {}) {
  const tileW = (camera.tileW ?? 76) * (camera.zoom ?? 1);
  const tileH = (camera.tileH ?? 38) * (camera.zoom ?? 1);
  const halfW = tileW * 0.5;
  const halfH = tileH * 0.5;

  const tiles = [];
  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      tiles.push({ col, row, elev: mapData.elevation[row][col] });
    }
  }
  // Check front-most and highest tiles first so elevated surfaces occlude tiles behind them.
  tiles.sort((a, b) => (b.col + b.row) - (a.col + a.row) || b.elev - a.elev);

  for (const t of tiles) {
    const center = gridToScreen(t.col, t.row, t.elev, camera);
    const dx = Math.abs(px - center.x) / halfW;
    const dy = Math.abs(py - center.y) / halfH;
    if (dx + dy <= 1.02) {
      return { col: t.col, row: t.row };
    }
  }
  return null;
}

/**
 * Bresenham grid raycast for direct-fire line of sight.
 */
export function hasLineOfSight(from, to, map) {
  let x0 = from.col;
  let y0 = from.row;
  const x1 = to.col;
  const y1 = to.row;
  const fromElev = Math.max(0, getElevation(map, x0, y0));
  const toElev = Math.max(0, getElevation(map, x1, y1));
  const sightFloor = Math.min(fromElev, toElev);

  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (x0 !== x1 || y0 !== y1) {
    if (!(x0 === from.col && y0 === from.row) && !(x0 === x1 && y0 === y1)) {
      const terrain = getTerrain(map, x0, y0);
      const elev = getElevation(map, x0, y0);
      if (terrain === 'full_cover' && elev >= sightFloor) {
        return false;
      }
    }
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
  return true;
}

/**
 * Evaluates directional cover between attacker position and defender position.
 * Returns 'none' | 'half' | 'full'.
 */
export function getCoverBetween(attacker, defender, map, units = []) {
  const dx = attacker.col - defender.col;
  const dy = attacker.row - defender.row;
  if (dx === 0 && dy === 0) return 'none';

  let best = 'none';
  for (const dir of CARDINAL_DIRS) {
    if (dx * dir.col + dy * dir.row <= 0) continue;
    const nc = defender.col + dir.col;
    const nr = defender.row + dir.row;
    if (!inBounds(nc, nr)) continue;

    const terrain = getTerrain(map, nc, nr);
    const coverElev = getElevation(map, nc, nr);
    const defElev = getElevation(map, defender.col, defender.row);
    if (coverElev < defElev) continue;

    if (terrain === 'full_cover') return 'full';
    if (terrain === 'half_cover') best = 'half';

    const guardian = units.find(
      (u) => u.alive && u.col === nc && u.row === nr && u.team === defender.team && u.statuses?.braceAura > 0,
    );
    if (guardian) best = 'half';
  }
  return best;
}

export function getElevationMod(attackerElev, defenderElev) {
  if (attackerElev > defenderElev) {
    return { hitMod: 15, dmgMod: 2, label: 'HIGH GROUND' };
  }
  if (attackerElev < defenderElev) {
    return { hitMod: -15, dmgMod: 0, label: 'LOW GROUND' };
  }
  return { hitMod: 0, dmgMod: 0, label: null };
}

/**
 * Checks whether an attacker flanks a defender (either via a threatening ally or rear arc).
 */
export function isFlanked(attacker, defender, units = [], fromPos = null) {
  const attPos = fromPos ?? attacker;
  const attDx = attPos.col - defender.col;
  const attDy = attPos.row - defender.row;
  if (attDx === 0 && attDy === 0) return false;

  // Rear-arc check against defender's facing vector
  if (defender.facing) {
    const facingDot = attDx * defender.facing.col + attDy * defender.facing.row;
    if (facingDot < 0) return true;
  }

  // Pincer check: another ally of attacker threatens defender from an opposite/orthogonal angle
  for (const ally of units) {
    if (!ally.alive || ally.id === attacker.id || ally.team !== attacker.team) continue;
    if (manhattan(ally, defender) > 2) continue;
    const allyDx = ally.col - defender.col;
    const allyDy = ally.row - defender.row;
    if (allyDx * attDx + allyDy * attDy <= 0) return true;
  }
  return false;
}

export function directionStep(from, to) {
  const dx = to.col - from.col;
  const dy = to.row - from.row;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return { col: Math.sign(dx), row: 0 };
  }
  return { col: 0, row: Math.sign(dy) };
}
