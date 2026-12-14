/**
 * Initiative turn queue, round transitions, [Tab] ready unit cycling, and victory/defeat evaluation.
 */

import { getTerrain } from './gridMath.js';
import { applyDamageToUnit } from './combatResolver.js';
import { resolveQuarryTremor } from './comboEngine.js';

export function buildTurnQueue(units) {
  return units
    .filter((u) => u.alive)
    .slice()
    .sort((a, b) => {
      if (b.init !== a.init) return b.init - a.init;
      if (a.team !== b.team) return a.team === 'player' ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    })
    .map((u) => u.id);
}

export function checkBattleOutcome(units) {
  const playersAlive = units.some((u) => u.alive && u.team === 'player');
  const enemiesAlive = units.some((u) => u.alive && u.team === 'enemy');
  if (!enemiesAlive) return 'VICTORY';
  if (!playersAlive) return 'DEFEAT';
  return null;
}

function tickRoundHazards(session) {
  const { map, units } = session;
  const events = [];

  for (const u of units) {
    if (!u.alive) continue;
    const t = getTerrain(map, u.col, u.row);
    if (t === 'fire' || (u.statuses?.burning ?? 0) > 0) {
      const dmg = 3;
      applyDamageToUnit(u, dmg);
      events.push({ type: 'floating_text', col: u.col, row: u.row, text: `-${dmg} BURN`, tone: 'fire' });
      if (u.statuses?.burning > 0) u.statuses.burning -= 1;
    }
    if (u.statuses?.exposed > 0) u.statuses.exposed -= 1;
  }

  for (let r = 0; r < map.fireTimers.length; r++) {
    for (let c = 0; c < map.fireTimers[r].length; c++) {
      if (map.fireTimers[r][c] > 0) {
        map.fireTimers[r][c] -= 1;
        if (map.fireTimers[r][c] === 0 && map.terrain[r][c] === 'fire') {
          map.terrain[r][c] = 'stone';
        }
      }
    }
  }

  if (events.length > 0) {
    session.vfxEvents.push(...events);
  }
}

function refreshUnitTurnStart(unit) {
  unit.hasMoved = false;
  unit.hasActed = false;
  if (unit.statuses) {
    unit.statuses.braceArmor = 0;
    unit.statuses.braceAura = 0;
    unit.statuses.overwatch = null;
  }
}

export function advanceTurn(session) {
  const active = session.units.find((u) => u.id === session.activeUnitId);
  if (active) {
    active.hasActedThisRound = true;
    if (active.statuses?.pinned > 0) active.statuses.pinned -= 1;
  }

  const outcome = checkBattleOutcome(session.units);
  if (outcome) {
    session.phase = outcome;
    session.activeUnitId = null;
    return outcome;
  }

  let nextId = null;
  for (const id of session.turnQueue) {
    const u = session.units.find((unit) => unit.id === id);
    if (u && u.alive && !u.hasActedThisRound) {
      nextId = id;
      break;
    }
  }

  if (!nextId) {
    tickRoundHazards(session);
    resolveQuarryTremor(session);
    const postHazard = checkBattleOutcome(session.units);
    if (postHazard) {
      session.phase = postHazard;
      session.activeUnitId = null;
      return postHazard;
    }

    session.turn += 1;
    for (const u of session.units) {
      u.hasActedThisRound = false;
    }
    session.turnQueue = buildTurnQueue(session.units);
    nextId = session.turnQueue[0] ?? null;
  }

  session.activeUnitId = nextId;
  const nextUnit = session.units.find((u) => u.id === nextId);
  if (nextUnit) {
    refreshUnitTurnStart(nextUnit);
  }
  return null;
}

/**
 * Cycles [Tab] across ready player units that have not acted yet this round.
 */
export function cycleReadyPlayerUnit(session) {
  if (session.phase !== 'PLAYING') return null;
  const current = session.units.find((u) => u.id === session.activeUnitId);
  if (!current || current.team !== 'player' || current.hasMoved || current.hasActed) {
    return null;
  }

  const readyPlayers = session.turnQueue
    .map((id) => session.units.find((u) => u.id === id))
    .filter((u) => u && u.alive && u.team === 'player' && !u.hasActedThisRound);

  if (readyPlayers.length <= 1) return current;
  const idx = readyPlayers.findIndex((u) => u.id === current.id);
  const next = readyPlayers[(idx + 1) % readyPlayers.length];

  // Swap turn queue slots so initiative display stays coherent
  const qIdxA = session.turnQueue.indexOf(current.id);
  const qIdxB = session.turnQueue.indexOf(next.id);
  if (qIdxA >= 0 && qIdxB >= 0) {
    session.turnQueue[qIdxA] = next.id;
    session.turnQueue[qIdxB] = current.id;
  }

  session.activeUnitId = next.id;
  refreshUnitTurnStart(next);
  return next;
}
