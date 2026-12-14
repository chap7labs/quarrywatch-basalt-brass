/**
 * Deterministic combat RNG, attack previews, hit/miss resolution, and status/combo integration.
 */

import {
  chebyshev,
  directionStep,
  getCoverBetween,
  getElevation,
  getElevationMod,
  getTerrain,
  hasLineOfSight,
  inBounds,
  isFlanked,
  manhattan,
} from './gridMath.js';
import { applyDisplacement, applyOilSlick, igniteOilChain, shatterCrackingLedge } from './comboEngine.js';
import { mapSeed, mulberry32 } from './rng.js';

export function applyDamageToUnit(unit, amount) {
  if (!unit.alive || amount <= 0) return 0;
  const dealt = Math.min(unit.hp, amount);
  unit.hp = Math.max(0, unit.hp - amount);
  if (unit.hp === 0) unit.alive = false;
  return dealt;
}

export function getEffectiveArmor(unit) {
  return (unit.armor ?? 0) + (unit.statuses?.braceArmor ?? 0);
}

export function getAttackableTiles(attacker, ability, map, units, fromPos = null) {
  const origin = fromPos ?? { col: attacker.col, row: attacker.row };
  if (ability.targeting === 'self') {
    return [{ col: origin.col, row: origin.row }];
  }

  const minR = ability.minRange ?? 1;
  const maxR = ability.range ?? 1;

  if (ability.targeting === 'tile') {
    const tiles = [];
    for (let row = 0; row < map.terrain.length; row++) {
      for (let col = 0; col < map.terrain[0].length; col++) {
        const dist = manhattan(origin, { col, row });
        if (dist < minR || dist > maxR) continue;
        if (getTerrain(map, col, row) === 'chasm') continue;
        tiles.push({ col, row });
      }
    }
    return tiles;
  }

  const targets = [];
  for (const u of units) {
    if (!u.alive || u.team === attacker.team) continue;
    const dist = manhattan(origin, u);
    if (dist < minR || dist > maxR) continue;
    if (!ability.arcOverCover && !hasLineOfSight(origin, u, map)) continue;
    targets.push({ col: u.col, row: u.row, unitId: u.id });
  }
  return targets;
}

/**
 * Computes tactical preview numbers and callout text before committing an action.
 */
const staticPreview = (modifiers, comboPreview, calloutText, defender = null) => ({
  hitChance: 100, baseDmg: 0, finalDmg: 0, modifiers, isLethal: false, isFlank: false,
  isHighGround: false, coverType: 'none', knockbackPreview: null, comboPreview, calloutText, defender,
});

export function previewAttack(attacker, targetPos, ability, map, units, fromPos = null, crackingTiles = null) {
  const origin = fromPos ?? { col: attacker.col, row: attacker.row };
  const defender = units.find((u) => u.alive && u.col === targetPos.col && u.row === targetPos.row && u.team !== attacker.team) ?? null;

  if (ability.kind === 'buff') return staticPreview(['+3 ARMOR', 'COUNTER OVERWATCH'], 'BRACE STANCE', `${ability.shortName} · +3 ARMOR · COUNTER ZONE`);
  if (ability.kind === 'hazard') return staticPreview(['3x3 TAR SLICK'], 'SETS TAR COMBO', `${ability.shortName} · COATS 3x3 TAR SLICK`, defender);

  const attElev = Math.max(0, getElevation(map, origin.col, origin.row));
  const defElev = Math.max(0, getElevation(map, targetPos.col, targetPos.row));
  const elevMod = getElevationMod(attElev, defElev);
  const coverType = ability.arcOverCover || !defender ? 'none' : getCoverBetween(origin, defender, map, units);
  const flank = defender ? (Boolean(ability.autoFlank) || isFlanked(attacker, defender, units, origin)) : false;
  const defTerrain = getTerrain(map, targetPos.col, targetPos.row);
  let tremorChain = Boolean(defender && (crackingTiles?.has(`${defender.col},${defender.row}`) || defTerrain === 'oil' || defTerrain === 'fire' || defTerrain === 'ember_grate'));

  let hitChance = ability.accuracy ?? 95;
  const modifiers = [];
  const direct = !ability.arcOverCover && ability.accuracy < 100;
  if (direct) {
    if (coverType === 'half') { hitChance -= 35; modifiers.push('PARAPET BLOCK -35%'); }
    else if (coverType === 'full') { hitChance -= 60; modifiers.push('PARAPET WALL -60%'); }
    if (elevMod.hitMod > 0) { hitChance += elevMod.hitMod; modifiers.push('LEDGE DROP +15%'); }
    else if (elevMod.hitMod < 0) { hitChance += elevMod.hitMod; modifiers.push('LOW LEDGE -15%'); }
    if (flank) { hitChance += 20; modifiers.push('PINCER +20%'); }
    if (tremorChain) { hitChance += 25; modifiers.push('TREMOR CHAIN +25%'); }
  } else {
    if (elevMod.hitMod > 0) modifiers.push('LEDGE DROP');
    if (flank) modifiers.push('PINCER');
    if (tremorChain) modifiers.push('TREMOR CHAIN +25%');
  }
  hitChance = Math.max(5, Math.min(100, hitChance));

  const baseDmg = (ability.power ?? 0) + (attacker.attack ?? 0);
  let dmg = baseDmg + (elevMod.dmgMod > 0 ? elevMod.dmgMod + (ability.highGroundBonus ?? 0) : 0) + (flank ? 3 : 0);
  if (defender?.statuses?.exposed > 0) dmg = Math.round(dmg * 1.35);
  const armor = defender && !ability.pierceArmor ? getEffectiveArmor(defender) : 0;
  const finalDmg = Math.max(1, dmg - armor);

  let knockbackPreview = null, comboPreview = null, extraDmg = 0;
  if (defender && (ability.knockback || ability.pull)) {
    const dir = ability.knockback ? directionStep(origin, defender) : directionStep(defender, origin);
    const steps = ability.knockback ?? ability.pull ?? 0;
    let tc = defender.col, tr = defender.row;
    for (let s = 0; s < steps; s++) {
      const nc = tc + dir.col, nr = tr + dir.row;
      if (!inBounds(nc, nr)) { extraDmg += ability.wallBonus ?? 4; knockbackPreview = { type: 'wall', col: tc, row: tr, dmg: extraDmg }; break; }
      const t = getTerrain(map, nc, nr);
      if (t === 'chasm') { knockbackPreview = { type: 'chasm', col: nc, row: nr, dmg: defender.hp }; extraDmg += defender.hp; break; }
      if (t === 'keg') { extraDmg += (ability.wallBonus ?? 4) + 10; knockbackPreview = { type: 'keg', col: nc, row: nr, dmg: extraDmg }; comboPreview = 'TAR/KEG DETONATION'; break; }
      if (t === 'half_cover' || t === 'full_cover' || units.some((u) => u.alive && u.col === nc && u.row === nr)) {
        extraDmg += ability.wallBonus ?? 4; knockbackPreview = { type: 'wall', col: nc, row: nr, dmg: extraDmg }; break;
      }
      tc = nc; tr = nr;
      if (crackingTiles?.has(`${nc},${nr}`)) {
        tremorChain = true;
        if (getElevation(map, nc, nr) <= 0) { knockbackPreview = { type: 'chasm', col: nc, row: nr, dmg: defender.hp }; extraDmg += defender.hp; comboPreview = 'TREMOR CHASM KO!'; break; }
        extraDmg += 4; comboPreview = 'LEDGE FRACTURE';
      }
      if (t === 'oil' || t === 'fire' || t === 'ember_grate') { extraDmg += 6; comboPreview = comboPreview ?? 'HAZARD IGNITE'; }
    }
  }

  if (ability.ignitesFire) {
    const hasOilOrKeg = [-1, 0, 1].some((dr) => [-1, 0, 1].some((dc) => {
      const c = targetPos.col + dc, r = targetPos.row + dr;
      return inBounds(c, r) && (getTerrain(map, c, r) === 'oil' || getTerrain(map, c, r) === 'keg');
    }));
    if (hasOilOrKeg) { comboPreview = 'CHAIN IGNITION +8 BURN'; extraDmg += 8; }
  }

  const totalEstimated = finalDmg + extraDmg;
  const isLethal = defender ? totalEstimated >= defender.hp : false;
  const tags = [];
  if (flank) tags.push('PINCER');
  if (elevMod.dmgMod > 0) tags.push('LEDGE DROP');
  if (tremorChain) tags.push('TREMOR CHAIN');
  const prefix = tags.length ? `${tags.join(' + ')} · ` : '';
  const calloutText = defender ? `${prefix}${hitChance}% HIT · -${totalEstimated} HP${isLethal ? ' → KO!' : ''}` : `${ability.shortName} · ${hitChance}% HIT · 3x3 BLAST`;

  return {
    hitChance, baseDmg, finalDmg, totalEstimated, modifiers, isLethal, isFlank: flank,
    isHighGround: elevMod.dmgMod > 0, coverType, knockbackPreview, comboPreview, calloutText, defender,
  };
}

/**
 * Executes an ability at targetPos, mutating session state and returning events + callout.
 */
export function resolveAttack(session, attacker, targetPos, ability) {
  const { map, units } = session;
  const events = [];
  const preview = previewAttack(attacker, targetPos, ability, map, units, null, session.crackingTiles);

  attacker.facing = directionStep(attacker, targetPos);
  if (attacker.facing.col === 0 && attacker.facing.row === 0) {
    attacker.facing = { col: 0, row: -1 };
  }

  // Buff abilities (Brace)
  if (ability.kind === 'buff') {
    attacker.statuses.braceArmor = ability.armorBonus ?? 3;
    attacker.statuses.braceAura = ability.adjacentCoverAura ? 1 : 0;
    if (ability.setsOverwatch) {
      attacker.statuses.overwatch = {
        center: { col: attacker.col, row: attacker.row },
        radius: ability.overwatchRadius ?? 1,
        charges: 1,
      };
    }
    const calloutText = `${ability.shortName} · +${attacker.statuses.braceArmor} ARMOR · OVERWATCH SET`;
    events.push({ type: 'brace_aura', col: attacker.col, row: attacker.row });
    events.push({ type: 'floating_text', col: attacker.col, row: attacker.row, text: '+3 ARMOR · BRACE', tone: 'cobalt' });
    session.lastCallout = calloutText;
    return { hit: true, roll: 0, preview, events, calloutText };
  }

  // Hazard abilities (Tar Flask)
  if (ability.kind === 'hazard') {
    events.push({ type: 'projectile_arc', fromCol: attacker.col, fromRow: attacker.row, toCol: targetPos.col, toRow: targetPos.row, kind: 'oil' });
    applyOilSlick(session, targetPos.col, targetPos.row, ability.aoeRadius ?? 1, events, applyDamageToUnit);
    const calloutText = `${ability.shortName} · 3x3 TAR SLICK COATED`;
    session.lastCallout = calloutText;
    return { hit: true, roll: 0, preview, events, calloutText };
  }

  const rng = session.rng ?? mulberry32(mapSeed(session.mapIndex ?? 0));
  const roll = preview.hitChance >= 100 ? 1 : Math.floor(rng() * 100) + 1;
  if (roll > preview.hitChance) {
    const mods = preview.modifiers.filter((m) => m.includes('PARAPET') || m.includes('LOW LEDGE'));
    const calloutText = `MISSED! ${mods.length ? `${mods.join(' · ')} · ` : ''}ROLL ${roll} > ${preview.hitChance}%`;
    let coverCol = targetPos.col, coverRow = targetPos.row;
    for (const c of [{ col: targetPos.col + Math.sign(attacker.col - targetPos.col), row: targetPos.row }, { col: targetPos.col, row: targetPos.row + Math.sign(attacker.row - targetPos.row) }]) {
      if (inBounds(c.col, c.row) && (getTerrain(map, c.col, c.row) === 'half_cover' || getTerrain(map, c.col, c.row) === 'full_cover')) { coverCol = c.col; coverRow = c.row; break; }
    }
    events.push({ type: 'bolt_deflect', fromCol: attacker.col, fromRow: attacker.row, toCol: targetPos.col, toRow: targetPos.row, coverCol, coverRow }, { type: 'floating_text', col: targetPos.col, row: targetPos.row, text: 'MISSED!', tone: 'slate' });
    session.lastCallout = calloutText;
    return { hit: false, roll, preview, events, calloutText };
  }

  if ((ability.aoeRadius ?? 0) > 0) {
    events.push({ type: 'projectile_arc', fromCol: attacker.col, fromRow: attacker.row, toCol: targetPos.col, toRow: targetPos.row, kind: 'cinder' }, { type: 'fire_burst', col: targetPos.col, row: targetPos.row });
    let hitCount = 0;
    for (const u of units) {
      if (!u.alive || u.id === attacker.id || chebyshev(u, targetPos) > ability.aoeRadius) continue;
      const dmg = Math.max(1, (ability.power ?? 3) + Math.floor((attacker.attack ?? 0) * 0.5) - getEffectiveArmor(u));
      applyDamageToUnit(u, dmg); hitCount += 1;
      events.push({ type: 'floating_text', col: u.col, row: u.row, text: `-${dmg} HP`, tone: 'crimson' });
    }
    let chain = { ignitedCount: 0, kegCount: 0, maxBurnApplied: 0, chasmKos: 0 };
    if (ability.shattersLedge) {
      const rA = ability.aoeRadius ?? 1;
      for (let dr = -rA; dr <= rA; dr++) for (let dc = -rA; dc <= rA; dc++) {
        const c = targetPos.col + dc, r = targetPos.row + dr;
        if (inBounds(c, r) && session.crackingTiles?.has(`${c},${r}`) && shatterCrackingLedge(session, c, r, events).chasmKo) chain.chasmKos += 1;
      }
    }
    if (ability.ignitesFire) {
      const ig = igniteOilChain(session, targetPos.col, targetPos.row, ability.burnDamage ?? 6, events, applyDamageToUnit);
      chain = { ...ig, chasmKos: chain.chasmKos + (ig.chasmKos ?? 0) };
    }
    const calloutText = chain.ignitedCount > 0 || chain.kegCount > 0
      ? `COMBO: ${ability.shortName} CHAIN · +${chain.maxBurnApplied || ability.burnDamage || 6} BURN!`
      : `${ability.shortName} · ${hitCount} TARGET${hitCount === 1 ? '' : 'S'} HIT`;
    session.lastCallout = calloutText;
    return { hit: true, roll, preview, events, calloutText };
  }

  const defender = preview.defender;
  if (!defender) return { hit: false, roll, preview, events, calloutText: 'NO TARGET' };

  events.push({ type: ability.range > 2 ? 'bolt_hit' : 'melee_hit', fromCol: attacker.col, fromRow: attacker.row, toCol: defender.col, toRow: defender.row });
  const dealt = applyDamageToUnit(defender, preview.finalDmg);
  events.push({ type: 'floating_text', col: defender.col, row: defender.row, text: `-${dealt} HP`, tone: preview.isFlank ? 'brass' : 'crimson' });

  if (ability.applyPinned && defender.alive) { defender.statuses.pinned = 1; events.push({ type: 'floating_text', col: defender.col, row: defender.row, text: 'PINNED (0 MOVE)', tone: 'cobalt' }); }
  if (ability.applyExposed && defender.alive) { defender.statuses.exposed = 2; events.push({ type: 'floating_text', col: defender.col, row: defender.row, text: 'EXPOSED +35%', tone: 'amber' }); }
  if (ability.setsOverwatch) attacker.statuses.overwatch = { center: { col: targetPos.col, row: targetPos.row }, radius: ability.overwatchRadius ?? 1, charges: 1 };
  if (ability.selfArmorBonus) attacker.statuses.braceArmor = (attacker.statuses.braceArmor ?? 0) + ability.selfArmorBonus;

  let disp = { collisionDmg: 0, chasmKo: false, burnDmg: 0, triggeredOil: false, triggeredKeg: false, shatteredLedge: false };
  if (defender.alive && (ability.knockback || ability.pull)) {
    const dir = ability.knockback ? directionStep(attacker, defender) : directionStep(defender, attacker);
    disp = applyDisplacement(session, attacker, defender, dir.col, dir.row, ability.knockback ?? ability.pull ?? 1, ability.wallBonus ?? 4, events, applyDamageToUnit);
  }

  let calloutText = preview.calloutText;
  if (disp.triggeredOil || disp.triggeredKeg) {
    calloutText = `COMBO: ${ability.shortName} + TAR IGNITE${disp.collisionDmg > 0 ? ` · +${disp.collisionDmg} COLLISION` : ''}${disp.burnDmg > 0 ? ` · +${disp.burnDmg} BURN!` : '!'}`;
  } else if (disp.chasmKo) calloutText = `COMBO: ${ability.shortName} → CHASM KO!`;
  else if (disp.collisionDmg > 0) calloutText = `${ability.shortName} · -${dealt} HP · +${disp.collisionDmg} COLLISION!`;
  else if (!defender.alive) {
    const tags = [];
    if (preview.isFlank) tags.push('PINCER');
    if (preview.isHighGround) tags.push('LEDGE DROP');
    calloutText = `${tags.length ? `${tags.join(' + ')} · ` : ''}${preview.hitChance}% HIT · -${dealt} HP → KO!`;
  }
  session.lastCallout = calloutText;
  return { hit: true, roll, preview, events, disp, calloutText };
}
