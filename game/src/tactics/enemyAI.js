/**
 * Tactical enemy AI evaluating move destinations, cover, elevation, flanking, and lethal abilities.
 */

import { ABILITIES } from '../data/abilities.js';
import { getAttackableTiles, previewAttack } from './combatResolver.js';
import { CARDINAL_DIRS, getElevation, getTerrain, inBounds, manhattan } from './gridMath.js';
import { computeMoveRange, reconstructPath } from './pathfinding.js';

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
        // For AoE mortar abilities, only consider tiles near at least one player unit
        if (ability.targeting === 'tile') {
          const hitsPlayer = units.some(
            (u) => u.alive && u.team === 'player' && Math.max(Math.abs(u.col - targetPos.col), Math.abs(u.row - targetPos.row)) <= (ability.aoeRadius ?? 1),
          );
          if (!hitsPlayer) continue;
        }

        const preview = previewAttack(enemy, targetPos, ability, map, units, tile, session.crackingTiles);
        let actionScore = posScore;

        if (preview.defender) {
          actionScore += 18 + preview.totalEstimated * 3.2 + preview.hitChance * 0.15;
          if (preview.isLethal) actionScore += 55;
          if (preview.isFlank) actionScore += 9;
          if (preview.isHighGround) actionScore += 7;
          if (preview.knockbackPreview?.type === 'chasm') actionScore += 45;
          if (ability.applyExposed) actionScore += 10;
        } else if (ability.targeting === 'tile') {
          const playersInBlast = units.filter(
            (u) => u.alive && u.team === 'player' && Math.max(Math.abs(u.col - targetPos.col), Math.abs(u.row - targetPos.row)) <= (ability.aoeRadius ?? 1),
          ).length;
          const alliesInBlast = units.filter(
            (u) => u.alive && u.team === 'enemy' && Math.max(Math.abs(u.col - targetPos.col), Math.abs(u.row - targetPos.row)) <= (ability.aoeRadius ?? 1),
          ).length;
          actionScore += playersInBlast * 22 - alliesInBlast * 16;
          if (preview.comboPreview) actionScore += 14;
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
