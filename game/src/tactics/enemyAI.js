/**
 * Tactical enemy AI evaluating move destinations, cover, elevation, flanking, and lethal abilities.
 */

import { ABILITIES } from '../data/abilities.js';
import { getAttackableTiles, previewAttack } from './combatResolver.js';
import { CARDINAL_DIRS, chebyshev, directionStep, getElevation, getTerrain, inBounds, manhattan } from './gridMath.js';
import { computeMoveRange, reconstructPath } from './pathfinding.js';

function shoveHazardScore(origin, target, map, crackingTiles) {
  const dir = directionStep(origin, target);
  const nc = target.col + dir.col, nr = target.row + dir.row;
  if (!inBounds(nc, nr)) return 0;
  const nt = getTerrain(map, nc, nr);
  let pts = crackingTiles?.has(`${nc},${nr}`) ? (getElevation(map, nc, nr) <= 0 ? 40 : 24) : 0;
  if (nt === 'chasm') pts += 42;
  else if (nt === 'fire' || nt === 'ember_grate') pts += 26;
  else if (nt === 'oil') pts += 20;
  return pts;
}

function tileSafetyAndPositionScore(col, row, enemy, map, units, crackingTiles) {
  let score = 0;
  const elev = getElevation(map, col, row);
  const terrain = getTerrain(map, col, row);

  if (terrain === 'fire' || terrain === 'ember_grate') score -= 28;
  else if (terrain === 'oil') score -= 14;
  if (crackingTiles?.has(`${col},${row}`)) score -= elev <= 0 ? 34 : 18;

  // Prefer elevated ledges (especially for artillery/ranged)
  score += elev * (enemy.range > 1 ? 7 : 4);

  // Check adjacent cover
  for (const dir of CARDINAL_DIRS) {
    const nc = col + dir.col;
    const nr = row + dir.row;
    if (!inBounds(nc, nr)) continue;
    const adj = getTerrain(map, nc, nr);
    if (adj === 'full_cover') score += 6;
    else if (adj === 'half_cover') score += 4;
    else if (adj === 'chasm') score -= 4; // Avoid standing right on chasm lips
  }

  // Distance to nearest player
  const players = units.filter((u) => u.alive && u.team === 'player');
  if (players.length > 0) {
    const minDist = Math.min(...players.map((p) => manhattan({ col, row }, p)));
    if (enemy.range > 1) {
      // Artillery prefers mid-range (3-4 tiles)
      score -= Math.abs(minDist - 3.5) * 3;
    } else {
      // Melee wants to close in
      score -= minDist * 3.5;
    }
  }

  return score;
}

/**
 * Returns the highest-scoring { moveTo, path, abilityId, targetPos, score } for an enemy unit.
 */
export function chooseEnemyAction(enemy, session) {
  const { map, units } = session;
  const moveMap = computeMoveRange(enemy, map, units);
  const candidates = Array.from(moveMap.values());

  let best = {
    moveTo: { col: enemy.col, row: enemy.row },
    path: [{ col: enemy.col, row: enemy.row }],
    abilityId: null,
    targetPos: null,
    score: -Infinity,
  };

  for (const tile of candidates) {
    const posScore = tileSafetyAndPositionScore(tile.col, tile.row, enemy, map, units, session.crackingTiles);

    // Evaluate staying/moving without attacking as fallback
    if (posScore > best.score) {
      best = {
        moveTo: { col: tile.col, row: tile.row },
        path: reconstructPath(moveMap, tile.col, tile.row),
        abilityId: null,
        targetPos: null,
        score: posScore,
      };
    }

    for (const abilityId of enemy.abilities) {
      const ability = ABILITIES[abilityId];
      if (!ability) continue;
      const targets = getAttackableTiles(enemy, ability, map, units, tile);

      for (const targetPos of targets) {
        const rA = ability.aoeRadius ?? 1;
        if (ability.targeting === 'tile' && !units.some((u) => u.alive && u.team === 'player' && chebyshev(u, targetPos) <= rA)) continue;

        const preview = previewAttack(enemy, targetPos, ability, map, units, tile, session.crackingTiles);
        let actionScore = posScore;

        if (preview.defender) {
          actionScore += 18 + preview.totalEstimated * 3.2 + preview.hitChance * 0.15;
          if (preview.isLethal) actionScore += 55;
          if (preview.isFlank) actionScore += 9;
          if (preview.isHighGround) actionScore += 7;
          const kb = preview.knockbackPreview?.type;
          actionScore += kb === 'chasm' ? 48 : kb === 'keg' ? 34 : kb === 'wall' ? 14 : 0;
          const cp = preview.comboPreview;
          actionScore += cp === 'TREMOR CHASM KO!' ? 45 : cp === 'LEDGE FRACTURE' ? 24 : cp === 'HAZARD IGNITE' ? 22 : 0;
          if (ability.knockback) actionScore += shoveHazardScore(tile, preview.defender, map, session.crackingTiles);
          if (ability.applyExposed) actionScore += 10;
        } else if (ability.targeting === 'tile') {
          const playersInBlast = units.filter((u) => u.alive && u.team === 'player' && chebyshev(u, targetPos) <= rA);
          const alliesInBlast = units.filter((u) => u.alive && u.team === 'enemy' && chebyshev(u, targetPos) <= rA).length;
          actionScore += playersInBlast.length * 22 - alliesInBlast * 16 + (preview.comboPreview ? 14 : 0);
          for (const p of playersInBlast) {
            const pt = getTerrain(map, p.col, p.row);
            if (pt === 'oil' || pt === 'fire' || session.crackingTiles?.has(`${p.col},${p.row}`)) actionScore += 14;
            if (ability.knockback) actionScore += shoveHazardScore(targetPos, p, map, session.crackingTiles) * 0.6;
          }
        }

        if (actionScore > best.score) {
          best = {
            moveTo: { col: tile.col, row: tile.row },
            path: reconstructPath(moveMap, tile.col, tile.row),
            abilityId,
            targetPos,
            score: actionScore,
          };
        }
      }
    }
  }

  return best;
}

function formatIntentLabel(ability, preview) {
  if (!ability) return 'INTENT: STRIKE';
  if (ability.id === 'lob_cinder') return 'INTENT: MORTAR';
  if (ability.id === 'slam') return preview?.knockbackPreview || preview?.comboPreview ? 'INTENT: SHOVE' : 'INTENT: SLAM';
  if (ability.knockback) return 'INTENT: SHOVE';
  if (ability.id === 'dagger_flank') return 'INTENT: RIPOSTE';
  return `INTENT: ${ability.shortName || 'STRIKE'}`;
}

/**
 * Returns structured enemy intent telegraphs for live UI and showcase states.
 */
export function getEnemyIntents(session) {
  if (!session || session.phase !== 'PLAYING') return [];
  const { map, units } = session;
  const intents = [];
  for (const enemy of units) {
    if (!enemy.alive || enemy.team !== 'enemy' || enemy.hasActedThisRound) continue;
    const plan = chooseEnemyAction(enemy, session);
    if (!plan.abilityId || !plan.targetPos) continue;
    const ability = ABILITIES[plan.abilityId];
    const preview = previewAttack(enemy, plan.targetPos, ability, map, units, plan.moveTo, session.crackingTiles);
    intents.push({
      unitId: enemy.id,
      fromCol: enemy.col,
      fromRow: enemy.row,
      targetCol: plan.targetPos.col,
      targetRow: plan.targetPos.row,
      label: formatIntentLabel(ability, preview),
    });
  }
  return intents;
}
