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
  const { map, units } = session, visited = new Set([`${originCol},${originRow}`]), ignitedTiles = [], kegTiles = [], queue = [{ col: originCol, row: originRow }];

  while (queue.length > 0) {
    const cur = queue.shift(), terrain = getTerrain(map, cur.col, cur.row), isOrigin = cur.col === originCol && cur.row === originRow;
    if (terrain === 'keg') {
      kegTiles.push(cur); map.terrain[cur.row][cur.col] = 'fire'; map.fireTimers[cur.row][cur.col] = 2; ignitedTiles.push(cur);
    } else if ((terrain === 'oil' || terrain === 'fire' || isOrigin) && terrain !== 'chasm' && !SOLID_OBSTACLES.has(terrain)) {
      if (terrain !== 'ember_grate') { map.terrain[cur.row][cur.col] = 'fire'; map.fireTimers[cur.row][cur.col] = 2; }
      ignitedTiles.push(cur);
    }
    for (const d of CARDINAL_DIRS) {
      const nc = cur.col + d.col, nr = cur.row + d.row, key = `${nc},${nr}`;
      if (!inBounds(nc, nr) || visited.has(key)) continue;
      const nt = getTerrain(map, nc, nr);
      if (nt === 'oil' || nt === 'keg' || nt === 'fire') { visited.add(key); queue.push({ col: nc, row: nr }); }
    }
  }

  const unitBurnDmg = new Map();
  let chasmKos = 0;
  for (const keg of kegTiles) {
    events.push({ type: 'keg_blast', col: keg.col, row: keg.row });
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const c = keg.col + dc, r = keg.row + dr;
      if (!inBounds(c, r)) continue;
      if (session.crackingTiles?.has(`${c},${r}`) && shatterCrackingLedge(session, c, r, events).chasmKo) chasmKos += 1;
      const t = getTerrain(map, c, r);
      if (t !== 'chasm' && !SOLID_OBSTACLES.has(t) && t !== 'ember_grate') { map.terrain[r][c] = 'fire'; map.fireTimers[r][c] = 2; }
      events.push({ type: 'fire_burst', col: c, row: r });
      for (const u of units) if (u.alive && u.col === c && u.row === r) unitBurnDmg.set(u.id, Math.max(unitBurnDmg.get(u.id) ?? 0, 8));
    }
  }

  for (const tile of ignitedTiles) {
    events.push({ type: 'oil_ignite', col: tile.col, row: tile.row });
    for (const u of units) if (u.alive && u.col === tile.col && u.row === tile.row) {
      unitBurnDmg.set(u.id, Math.max(unitBurnDmg.get(u.id) ?? 0, kegTiles.length > 0 ? 8 : baseBurn));
    }
  }

  let maxBurnApplied = 0;
  for (const [unitId, burnDmg] of unitBurnDmg.entries()) {
    const unit = units.find((u) => u.id === unitId);
    if (!unit || !unit.alive) continue;
    applyDamageToUnit(unit, burnDmg); unit.statuses.burning = 2; maxBurnApplied = Math.max(maxBurnApplied, burnDmg);
    events.push({ type: 'floating_text', col: unit.col, row: unit.row, text: `-${burnDmg} BURN!`, tone: 'fire' });
  }
  return { ignitedCount: ignitedTiles.length, kegCount: kegTiles.length, maxBurnApplied, chasmKos };
}

export function checkOverwatchTriggers(session, targetUnit, col, row, events = []) {
  if (!targetUnit.alive) return 0;
  let triggered = 0;
  for (const watcher of session.units) {
    if (!watcher.alive || watcher.team === targetUnit.team) continue;
    const ow = watcher.statuses?.overwatch;
    if (!ow || ow.charges <= 0 || chebyshev({ col, row }, ow.center) > ow.radius) continue;
    ow.charges -= 1; triggered += 1;
    const dmg = Math.max(2, watcher.attack + 1 - Math.floor((targetUnit.armor ?? 0) * 0.5));
    applyDamageToUnit(targetUnit, dmg);
    events.push({ type: 'overwatch_shot', fromCol: watcher.col, fromRow: watcher.row, toCol: col, toRow: row }, { type: 'floating_text', col, row, text: `OVERWATCH -${dmg} HP!`, tone: 'cobalt' });
    if (!targetUnit.alive) break;
  }
  return triggered;
}

/**
 * Applies step-by-step knockback or pull displacement, resolving wall slams, chasms, kegs, and oil fire.
 */
export function applyDisplacement(session, sourceUnit, targetUnit, dirCol, dirRow, steps, wallBonus = 4, events = []) {
  const { map, units } = session;
  let collisionDmg = 0, chasmKo = false, burnDmg = 0, triggeredOil = false, triggeredKeg = false, shatteredLedge = false;
  if (!targetUnit.alive || (dirCol === 0 && dirRow === 0)) return { collisionDmg, chasmKo, burnDmg, triggeredOil, triggeredKeg, shatteredLedge };

  const startElev = getElevation(map, targetUnit.col, targetUnit.row);
  const sourceElev = sourceUnit ? getElevation(map, sourceUnit.col, sourceUnit.row) : startElev;

  for (let s = 0; s < steps && targetUnit.alive; s++) {
    const nc = targetUnit.col + dirCol, nr = targetUnit.row + dirRow;
    if (!inBounds(nc, nr)) {
      collisionDmg += wallBonus; applyDamageToUnit(targetUnit, wallBonus);
      events.push({ type: 'wall_slam', col: targetUnit.col, row: targetUnit.row }, { type: 'floating_text', col: targetUnit.col, row: targetUnit.row, text: `+${wallBonus} WALL SLAM`, tone: 'brass' });
      break;
    }
    const nextTerrain = getTerrain(map, nc, nr), nextElev = getElevation(map, nc, nr);
    if (nextTerrain === 'chasm' || nextElev < 0) {
      targetUnit.col = nc; targetUnit.row = nr; targetUnit.hp = 0; targetUnit.alive = false; chasmKo = true;
      events.push({ type: 'chasm_ko', col: nc, row: nr }, { type: 'floating_text', col: nc, row: nr, text: 'CHASM KO!', tone: 'crimson' });
      break;
    }
    if (nextTerrain === 'keg') {
      const impactDmg = wallBonus + 2;
      collisionDmg += impactDmg; applyDamageToUnit(targetUnit, impactDmg); triggeredKeg = true;
      events.push({ type: 'wall_slam', col: nc, row: nr });
      const chain = igniteOilChain(session, nc, nr, 8, events);
      triggeredOil = chain.ignitedCount > 0; burnDmg = Math.max(burnDmg, chain.maxBurnApplied);
      if (chain.chasmKos > 0 && !targetUnit.alive) chasmKo = true;
      break;
    }
    if (SOLID_OBSTACLES.has(nextTerrain) || nextElev - getElevation(map, targetUnit.col, targetUnit.row) > 1) {
      const slamDmg = wallBonus + (sourceElev > startElev ? 2 : 0);
      collisionDmg += slamDmg; applyDamageToUnit(targetUnit, slamDmg);
      events.push({ type: 'wall_slam', col: nc, row: nr }, { type: 'floating_text', col: targetUnit.col, row: targetUnit.row, text: `+${slamDmg} COLLISION`, tone: 'brass' });
      break;
    }
    const blocker = units.find((u) => u.alive && u.id !== targetUnit.id && u.col === nc && u.row === nr);
    if (blocker) {
      collisionDmg += wallBonus; applyDamageToUnit(targetUnit, wallBonus); applyDamageToUnit(blocker, 2);
      events.push({ type: 'wall_slam', col: nc, row: nr }, { type: 'floating_text', col: targetUnit.col, row: targetUnit.row, text: `+${wallBonus} CRASH!`, tone: 'brass' });
      break;
    }

    targetUnit.col = nc; targetUnit.row = nr;
    events.push({ type: 'unit_slide', unitId: targetUnit.id, col: nc, row: nr });
    checkOverwatchTriggers(session, targetUnit, nc, nr, events);
    if (!targetUnit.alive) break;

    const landed = getTerrain(map, nc, nr);
    const nearHazard = CARDINAL_DIRS.some((d) => {
      const tc = nc + d.col, tr = nr + d.row;
      if (!inBounds(tc, tr)) return false;
      const adj = getTerrain(map, tc, tr);
      return adj === 'fire' || adj === 'ember_grate' || adj === 'keg';
    });
    if ((landed === 'oil' && (targetUnit.statuses?.burning > 0 || nearHazard)) || ((landed === 'fire' || landed === 'ember_grate') && nearHazard)) {
      const chain = igniteOilChain(session, nc, nr, 8, events);
      triggeredOil = chain.ignitedCount > 0; triggeredKeg = triggeredKeg || chain.kegCount > 0; burnDmg = Math.max(burnDmg, chain.maxBurnApplied);
      if (chain.chasmKos > 0) { shatteredLedge = true; if (!targetUnit.alive) chasmKo = true; }
    } else if (landed === 'fire' || landed === 'ember_grate') {
      applyDamageToUnit(targetUnit, 6); targetUnit.statuses.burning = 2; burnDmg = Math.max(burnDmg, 6);
      events.push({ type: 'fire_burst', col: nc, row: nr }, { type: 'floating_text', col: nc, row: nr, text: '-6 BURN!', tone: 'fire' });
    }
    if (session.crackingTiles?.has(`${nc},${nr}`)) {
      const sh = shatterCrackingLedge(session, nc, nr, events);
      if (sh.shattered) shatteredLedge = true;
      if (sh.chasmKo) { chasmKo = true; break; }
    }
  }
  return { collisionDmg, chasmKo, burnDmg, triggeredOil, triggeredKeg, shatteredLedge };
}

export function shatterCrackingLedge(session, col, row, events = null) {
  const { map, units } = session, ev = events ?? [];
  if (!map || !inBounds(col, row)) return { shattered: false, collapsedToChasm: false, newElev: -1, chasmKo: false, events: ev };
  const elev = getElevation(map, col, row), terrain = getTerrain(map, col, row);
  session.crackingTiles?.delete(`${col},${row}`);
  if (terrain === 'chasm' || elev < 0) return { shattered: false, collapsedToChasm: false, newElev: elev, chasmKo: false, events: ev };

  let collapsedToChasm = false, chasmKo = false, newElev = elev - 1;
  if (elev > 0) {
    map.elevation[row][col] = newElev;
    ev.push({ type: 'ledge_fracture', col, row, newElev }, { type: 'floating_text', col, row, text: 'LEDGE DROP!', tone: 'amber' });
  } else {
    newElev = -1; collapsedToChasm = true;
    map.elevation[row][col] = -1; map.terrain[row][col] = 'chasm';
    ev.push({ type: 'ledge_collapse', col, row });
    for (const u of units) if (u.alive && u.col === col && u.row === row) { u.hp = 0; u.alive = false; chasmKo = true; }
    if (chasmKo) ev.push({ type: 'chasm_ko', col, row });
    ev.push({ type: 'floating_text', col, row, text: chasmKo ? 'CHASM KO!' : 'CHASM!', tone: 'crimson' });
  }
  if (!events && ev.length) session.vfxEvents.push(...ev);
  return { shattered: true, collapsedToChasm, newElev, chasmKo, events: ev };
}

export function resolveQuarryTremor(session) {
  const { map, units } = session, events = [], keys = Array.from(session.crackingTiles ?? []);
  session.crackingTiles = new Set();
  session.lastTremorCollapsed = [];
  let chasmKos = 0;
  for (const k of keys) {
    const [col, row] = k.split(',').map(Number), res = shatterCrackingLedge(session, col, row, events);
    if (res.shattered) session.lastTremorCollapsed.push({ col, row, newElev: res.newElev, collapsedToChasm: res.collapsedToChasm });
    if (res.chasmKo) chasmKos += 1;
  }
  const rng = session.rng ?? Math.random, cands = [];
  for (let r = 0; r < map.terrain.length; r++) {
    for (let c = 0; c < map.terrain[0].length; c++) {
      const t = getTerrain(map, c, r), e = getElevation(map, c, r);
      if (e < 0 || t === 'chasm' || SOLID_OBSTACLES.has(t) || t === 'keg') continue;
      const adjC = CARDINAL_DIRS.some((d) => inBounds(c + d.col, r + d.row) && getTerrain(map, c + d.col, r + d.row) === 'chasm');
      const nearU = units.some((u) => u.alive && Math.abs(u.col - c) + Math.abs(u.row - r) <= 1);
      cands.push({ key: `${c},${r}`, score: (adjC || e > 0 || nearU ? 10 : 0) + (adjC ? 2 : 0) + (nearU ? 1 : 0) + rng() });
    }
  }
  cands.sort((a, b) => b.score - a.score);
  for (let i = 0; i < Math.min(3, cands.length); i++) session.crackingTiles.add(cands[i].key);
  session.tremorCountdown = 1;
  if (events.length) session.vfxEvents.push(...events);
  return { collapsed: session.lastTremorCollapsed, nextCracking: Array.from(session.crackingTiles), chasmKos, events };
}
