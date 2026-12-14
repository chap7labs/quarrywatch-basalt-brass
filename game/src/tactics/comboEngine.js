/**
 * Environmental combos, knockback/pull displacement, oil/keg chain detonations, and Overwatch triggers.
 */

import { CARDINAL_DIRS, chebyshev, getElevation, getTerrain, inBounds } from './gridMath.js';

const SOLID_OBSTACLES = new Set(['half_cover', 'full_cover']);

export function applyDamageToUnit(unit, amount) {
  if (!unit.alive || amount <= 0) return 0;
  const dealt = Math.min(unit.hp, amount);
  unit.hp = Math.max(0, unit.hp - amount);
  if (unit.hp === 0) {
    unit.alive = false;
  }
  return dealt;
}

export function applyOilSlick(session, centerCol, centerRow, radius = 1, events = []) {
  const { map } = session;
  let ignitedAt = null;
  for (let dr = -radius; dr <= radius; dr++) {
    for (let dc = -radius; dc <= radius; dc++) {
      const c = centerCol + dc;
      const r = centerRow + dr;
      if (!inBounds(c, r)) continue;
      const t = getTerrain(map, c, r);
      if (t === 'chasm' || SOLID_OBSTACLES.has(t) || t === 'keg') continue;
      if (t === 'ember_grate' || t === 'fire') {
        ignitedAt = { col: c, row: r };
        continue;
      }
      map.terrain[r][c] = 'oil';
      events.push({ type: 'oil_splatter', col: c, row: r });
    }
  }
  if (ignitedAt) {
    igniteOilChain(session, ignitedAt.col, ignitedAt.row, 6, events);
  }
}

/**
 * Flood-fills connected oil slicks, active fire, and adjacent kegs/ember grates into a chain detonation.
 */
export function igniteOilChain(session, originCol, originRow, baseBurn = 6, events = []) {
  const { map, units } = session;
  const visited = new Set();
  const ignitedTiles = [];
  const kegTiles = [];
  const queue = [{ col: originCol, row: originRow }];
  visited.add(`${originCol},${originRow}`);

  while (queue.length > 0) {
    const cur = queue.shift();
    const terrain = getTerrain(map, cur.col, cur.row);
    const isOrigin = cur.col === originCol && cur.row === originRow;

    if (terrain === 'keg') {
      kegTiles.push(cur);
      map.terrain[cur.row][cur.col] = 'fire';
      map.fireTimers[cur.row][cur.col] = 2;
      ignitedTiles.push(cur);
    } else if (terrain === 'oil' || terrain === 'fire' || isOrigin) {
      if (terrain !== 'chasm' && !SOLID_OBSTACLES.has(terrain)) {
        if (terrain !== 'ember_grate') {
          map.terrain[cur.row][cur.col] = 'fire';
          map.fireTimers[cur.row][cur.col] = 2;
        }
        ignitedTiles.push(cur);
      }
    }

    for (const dir of CARDINAL_DIRS) {
      const nc = cur.col + dir.col;
      const nr = cur.row + dir.row;
      const key = `${nc},${nr}`;
      if (!inBounds(nc, nr) || visited.has(key)) continue;
      const nt = getTerrain(map, nc, nr);
      if (nt === 'oil' || nt === 'keg' || nt === 'fire') {
        visited.add(key);
        queue.push({ col: nc, row: nr });
      }
    }
  }

  // Kegs splash 3x3 and can ignite neighboring oil/kegs
  const unitBurnDmg = new Map();
  for (const keg of kegTiles) {
    events.push({ type: 'keg_blast', col: keg.col, row: keg.row });
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const c = keg.col + dc;
        const r = keg.row + dr;
        if (!inBounds(c, r)) continue;
        const t = getTerrain(map, c, r);
        if (t !== 'chasm' && !SOLID_OBSTACLES.has(t) && t !== 'ember_grate') {
          map.terrain[r][c] = 'fire';
          map.fireTimers[r][c] = 2;
        }
        events.push({ type: 'fire_burst', col: c, row: r });
        for (const u of units) {
          if (u.alive && u.col === c && u.row === r) {
            unitBurnDmg.set(u.id, Math.max(unitBurnDmg.get(u.id) ?? 0, 8));
          }
        }
      }
    }
  }

  for (const tile of ignitedTiles) {
    events.push({ type: 'oil_ignite', col: tile.col, row: tile.row });
    for (const u of units) {
      if (u.alive && u.col === tile.col && u.row === tile.row) {
        const dmg = kegTiles.length > 0 ? 8 : baseBurn;
        unitBurnDmg.set(u.id, Math.max(unitBurnDmg.get(u.id) ?? 0, dmg));
      }
    }
  }

  let maxBurnApplied = 0;
  for (const [unitId, burnDmg] of unitBurnDmg.entries()) {
    const unit = units.find((u) => u.id === unitId);
    if (!unit || !unit.alive) continue;
    applyDamageToUnit(unit, burnDmg);
    unit.statuses.burning = 2;
    maxBurnApplied = Math.max(maxBurnApplied, burnDmg);
    events.push({
      type: 'floating_text',
      col: unit.col,
      row: unit.row,
      text: `-${burnDmg} BURN!`,
      tone: 'fire',
    });
  }

  return {
    ignitedCount: ignitedTiles.length,
    kegCount: kegTiles.length,
    maxBurnApplied,
  };
}

/**
 * Checks whether moving into (col, row) triggers an opposing unit's Overwatch zone.
 */
export function checkOverwatchTriggers(session, targetUnit, col, row, events = []) {
  if (!targetUnit.alive) return 0;
  let triggered = 0;
  for (const watcher of session.units) {
    if (!watcher.alive || watcher.team === targetUnit.team) continue;
    const ow = watcher.statuses?.overwatch;
    if (!ow || ow.charges <= 0) continue;
    if (chebyshev({ col, row }, ow.center) <= ow.radius) {
      ow.charges -= 1;
      triggered += 1;
      const dmg = Math.max(2, watcher.attack + 1 - Math.floor((targetUnit.armor ?? 0) * 0.5));
      applyDamageToUnit(targetUnit, dmg);
      events.push({
        type: 'overwatch_shot',
        fromCol: watcher.col,
        fromRow: watcher.row,
        toCol: col,
        toRow: row,
      });
      events.push({
        type: 'floating_text',
        col,
        row,
        text: `OVERWATCH -${dmg} HP!`,
        tone: 'cobalt',
      });
      if (!targetUnit.alive) break;
    }
  }
  return triggered;
}

/**
 * Applies step-by-step knockback or pull displacement, resolving wall slams, chasms, kegs, and oil fire.
 */
export function applyDisplacement(session, sourceUnit, targetUnit, dirCol, dirRow, steps, wallBonus = 4, events = []) {
  const { map, units } = session;
  let collisionDmg = 0;
  let chasmKo = false;
  let burnDmg = 0;
  let triggeredOil = false;
  let triggeredKeg = false;

  if (!targetUnit.alive || (dirCol === 0 && dirRow === 0)) {
    return { collisionDmg, chasmKo, burnDmg, triggeredOil, triggeredKeg };
  }

  const startElev = getElevation(map, targetUnit.col, targetUnit.row);
  const sourceElev = sourceUnit ? getElevation(map, sourceUnit.col, sourceUnit.row) : startElev;

  for (let s = 0; s < steps; s++) {
    if (!targetUnit.alive) break;
    const nc = targetUnit.col + dirCol;
    const nr = targetUnit.row + dirRow;

    if (!inBounds(nc, nr)) {
      collisionDmg += wallBonus;
      applyDamageToUnit(targetUnit, wallBonus);
      events.push({ type: 'wall_slam', col: targetUnit.col, row: targetUnit.row });
      events.push({ type: 'floating_text', col: targetUnit.col, row: targetUnit.row, text: `+${wallBonus} WALL SLAM`, tone: 'brass' });
      break;
    }

    const nextTerrain = getTerrain(map, nc, nr);
    const nextElev = getElevation(map, nc, nr);

    if (nextTerrain === 'chasm' || nextElev < 0) {
      targetUnit.col = nc;
      targetUnit.row = nr;
      targetUnit.hp = 0;
      targetUnit.alive = false;
      chasmKo = true;
      events.push({ type: 'chasm_ko', col: nc, row: nr });
      events.push({ type: 'floating_text', col: nc, row: nr, text: 'CHASM KO!', tone: 'crimson' });
      break;
    }

    if (nextTerrain === 'keg') {
      const impactDmg = wallBonus + (sourceElev > startElev ? 2 : 2);
      collisionDmg += impactDmg;
      applyDamageToUnit(targetUnit, impactDmg);
      triggeredKeg = true;
      events.push({ type: 'wall_slam', col: nc, row: nr });
      const chain = igniteOilChain(session, nc, nr, 8, events);
      triggeredOil = chain.ignitedCount > 0;
      burnDmg = Math.max(burnDmg, chain.maxBurnApplied);
      break;
    }

    if (SOLID_OBSTACLES.has(nextTerrain) || nextElev - getElevation(map, targetUnit.col, targetUnit.row) > 1) {
      const slamDmg = wallBonus + (sourceElev > startElev ? 2 : 0);
      collisionDmg += slamDmg;
      applyDamageToUnit(targetUnit, slamDmg);
      events.push({ type: 'wall_slam', col: nc, row: nr });
      events.push({ type: 'floating_text', col: targetUnit.col, row: targetUnit.row, text: `+${slamDmg} COLLISION`, tone: 'brass' });
      break;
    }

    const blocker = units.find((u) => u.alive && u.id !== targetUnit.id && u.col === nc && u.row === nr);
    if (blocker) {
      collisionDmg += wallBonus;
      applyDamageToUnit(targetUnit, wallBonus);
      applyDamageToUnit(blocker, 2);
      events.push({ type: 'wall_slam', col: nc, row: nr });
      events.push({ type: 'floating_text', col: targetUnit.col, row: targetUnit.row, text: `+${wallBonus} CRASH!`, tone: 'brass' });
      break;
    }

    // Move target one tile
    targetUnit.col = nc;
    targetUnit.row = nr;
    events.push({ type: 'unit_slide', unitId: targetUnit.id, col: nc, row: nr });

    checkOverwatchTriggers(session, targetUnit, nc, nr, events);
    if (!targetUnit.alive) break;

    const landedTerrain = getTerrain(map, nc, nr);
    const nearFireOrEmber = CARDINAL_DIRS.some((d) => {
      const tc = nc + d.col;
      const tr = nr + d.row;
      if (!inBounds(tc, tr)) return false;
      const adj = getTerrain(map, tc, tr);
      return adj === 'fire' || adj === 'ember_grate' || adj === 'keg';
    });

    if (
      (landedTerrain === 'oil' && (targetUnit.statuses?.burning > 0 || nearFireOrEmber)) ||
      ((landedTerrain === 'fire' || landedTerrain === 'ember_grate') && nearFireOrEmber)
    ) {
      const chain = igniteOilChain(session, nc, nr, 8, events);
      triggeredOil = chain.ignitedCount > 0;
      triggeredKeg = triggeredKeg || chain.kegCount > 0;
      burnDmg = Math.max(burnDmg, chain.maxBurnApplied);
    } else if (landedTerrain === 'fire' || landedTerrain === 'ember_grate') {
      const fireDmg = 6;
      applyDamageToUnit(targetUnit, fireDmg);
      targetUnit.statuses.burning = 2;
      burnDmg = Math.max(burnDmg, fireDmg);
      events.push({ type: 'fire_burst', col: nc, row: nr });
      events.push({ type: 'floating_text', col: nc, row: nr, text: `-${fireDmg} BURN!`, tone: 'fire' });
    }
  }

  return { collisionDmg, chasmKo, burnDmg, triggeredOil, triggeredKeg };
}
