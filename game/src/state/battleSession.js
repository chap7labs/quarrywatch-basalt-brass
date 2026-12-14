/**
 * Complete battle session state machine, campaign progression, undo, and deterministic showcase states.
 */

import { ABILITIES } from '../data/abilities.js';
import { CAMPAIGN_MAPS } from '../data/maps.js';
import { ENEMY_ARCHETYPES, PLAYER_CLASSES } from '../data/units.js';
import { getAttackableTiles, mulberry32, previewAttack, resolveAttack } from '../tactics/combatResolver.js';
import { chooseEnemyAction } from '../tactics/enemyAI.js';
import { directionStep, getTerrain } from '../tactics/gridMath.js';
import { computeMoveRange, reconstructPath, tileKey } from '../tactics/pathfinding.js';
import { advanceTurn, buildTurnQueue, checkBattleOutcome, cycleReadyPlayerUnit } from '../tactics/turnQueue.js';

function cloneMapState(mapTemplate) {
  const rows = mapTemplate.terrain.length;
  const cols = mapTemplate.terrain[0].length;
  return {
    ...mapTemplate,
    elevation: mapTemplate.elevation.map((r) => r.slice()),
    terrain: mapTemplate.terrain.map((r) => r.slice()),
    fireTimers: Array.from({ length: rows }, () => Array(cols).fill(0)),
  };
}

function createPlayerUnit(classId, col, row, idx) {
  const cls = PLAYER_CLASSES[classId];
  return {
    id: `p_${classId}_${idx}`,
    team: 'player',
    classId,
    name: cls.name,
    role: cls.role,
    palette: cls.palette,
    weapon: cls.weapon,
    silhouette: cls.silhouette,
    col,
    row,
    facing: { col: 0, row: -1 },
    hp: cls.stats.hp,
    maxHp: cls.stats.hp,
    move: cls.stats.move,
    attack: cls.stats.attack,
    armor: cls.stats.armor,
    init: cls.stats.init,
    range: cls.stats.range,
    abilities: cls.abilities.slice(),
    alive: true,
    hasMoved: false,
    hasActed: false,
    hasActedThisRound: false,
    statuses: {
      exposed: 0,
      burning: 0,
      braceArmor: 0,
      braceAura: 0,
      overwatch: null,
    },
  };
}

function createEnemyUnit(archetypeId, col, row, idx) {
  const arch = ENEMY_ARCHETYPES[archetypeId];
  return {
    id: `e_${archetypeId}_${idx}`,
    team: 'enemy',
    archetypeId,
    name: arch.name,
    role: arch.role,
    palette: arch.palette,
    behavior: arch.behavior,
    col,
    row,
    facing: { col: 0, row: 1 },
    hp: arch.stats.hp,
    maxHp: arch.stats.hp,
    move: arch.stats.move,
    attack: arch.stats.attack,
    armor: arch.stats.armor,
    init: arch.stats.init,
    range: arch.stats.range,
    abilities: arch.abilities.slice(),
    alive: true,
    hasMoved: false,
    hasActed: false,
    hasActedThisRound: false,
    statuses: {
      exposed: 0,
      burning: 0,
      braceArmor: 0,
      braceAura: 0,
      overwatch: null,
    },
  };
}

export function createBattleSession(mapIndex = 0, seed = 20261213) {
  const session = {
    phase: 'PLAYING',
    mapIndex: 0,
    seed,
    rng: mulberry32(seed),
    map: null,
    units: [],
    turnQueue: [],
    activeUnitId: null,
    turn: 1,
    selectedAbilityId: null,
    moveRange: new Map(),
    attackRange: [],
    moveSnapshot: null,
    hoverTile: null,
    targetHighlight: null,
    preview: null,
    vfxEvents: [],
    lastCallout: '',
    lastPath: [],
    campaignCleared: [],
    stats: {
      enemiesTotal: 0,
      enemiesDefeated: 0,
      stars: 3,
      shotsFired: 0,
      combosTriggered: 0,
    },
  };
  loadMap(session, mapIndex, seed);
  return session;
}

export function getActiveUnit(session) {
  return session.units.find((u) => u.id === session.activeUnitId && u.alive) ?? null;
}

export function updateUnitOverlays(session) {
  const active = getActiveUnit(session);
  if (!active || active.team !== 'player' || session.phase !== 'PLAYING') {
    session.moveRange = new Map();
    session.attackRange = [];
    session.preview = null;
    return;
  }

  session.moveRange = active.hasMoved ? new Map() : computeMoveRange(active, session.map, session.units);
  if (!session.selectedAbilityId || !active.abilities.includes(session.selectedAbilityId)) {
    session.selectedAbilityId = active.abilities[0] ?? null;
  }
  const ability = ABILITIES[session.selectedAbilityId];
  session.attackRange = ability && !active.hasActed
    ? getAttackableTiles(active, ability, session.map, session.units)
    : [];

  if (session.hoverTile) {
    hoverAt(session, session.hoverTile.col, session.hoverTile.row);
  } else {
    session.preview = null;
  }
}

export function loadMap(session, mapIndex = 0, seed = session.seed) {
  const safeIndex = Math.max(0, Math.min(CAMPAIGN_MAPS.length - 1, mapIndex));
  const template = CAMPAIGN_MAPS[safeIndex];
  session.mapIndex = safeIndex;
  session.seed = seed;
  session.rng = mulberry32(seed + safeIndex * 977);
  session.map = cloneMapState(template);
  session.phase = 'PLAYING';
  session.turn = 1;
  session.moveSnapshot = null;
  session.hoverTile = null;
  session.targetHighlight = null;
  session.preview = null;
  session.vfxEvents = [];
  session.lastPath = [];
  session.lastCallout = `${template.name.toUpperCase()} · MAP ${template.index} OF ${CAMPAIGN_MAPS.length}`;

  const players = template.playerSpawns.map((sp, i) => createPlayerUnit(sp.classId, sp.col, sp.row, i));
  const enemies = template.enemySpawns.map((sp, i) => createEnemyUnit(sp.archetypeId, sp.col, sp.row, i));
  session.units = [...players, ...enemies];
  session.turnQueue = buildTurnQueue(session.units);
  session.activeUnitId = session.turnQueue[0] ?? null;
  session.selectedAbilityId = getActiveUnit(session)?.abilities[0] ?? null;
  session.stats = {
    enemiesTotal: enemies.length,
    enemiesDefeated: 0,
    stars: 3,
    shotsFired: 0,
    combosTriggered: 0,
  };
  updateUnitOverlays(session);
  return session;
}

export function restartMap(session) {
  return loadMap(session, session.mapIndex, session.seed);
}

export function nextMap(session) {
  const nextIdx = (session.mapIndex + 1) % CAMPAIGN_MAPS.length;
  return loadMap(session, nextIdx, session.seed);
}

export function selectAbility(session, abilityId) {
  const active = getActiveUnit(session);
  if (!active || active.team !== 'player' || session.phase !== 'PLAYING') return false;
  if (!active.abilities.includes(abilityId)) return false;
  session.selectedAbilityId = abilityId;
  updateUnitOverlays(session);
  return true;
}

export function cycleReadyUnit(session) {
  const next = cycleReadyPlayerUnit(session);
  if (next) {
    session.moveSnapshot = null;
    session.selectedAbilityId = next.abilities[0] ?? null;
    updateUnitOverlays(session);
  }
  return next;
}

export function moveActiveUnit(session, col, row) {
  if (session.phase !== 'PLAYING') return false;
  const active = getActiveUnit(session);
  if (!active || active.team !== 'player' || active.hasMoved) return false;
  if (col === active.col && row === active.row) return false;
  const key = tileKey(col, row);
  if (!session.moveRange.has(key)) return false;

  const path = reconstructPath(session.moveRange, col, row);
  session.moveSnapshot = {
    unitId: active.id,
    col: active.col,
    row: active.row,
    facing: { ...active.facing },
  };
  active.facing = directionStep({ col: active.col, row: active.row }, { col, row });
  active.col = col;
  active.row = row;
  active.hasMoved = true;
  session.lastPath = path;

  const landed = getTerrain(session.map, col, row);
  if (landed === 'steam_vent') {
    session.lastCallout = `${active.name.toUpperCase()} VENT BOOST · +1 MOVE NEXT TURN`;
  }

  updateUnitOverlays(session);
  return true;
}

export function undoMove(session) {
  if (session.phase !== 'PLAYING' || !session.moveSnapshot) return false;
  const active = getActiveUnit(session);
  if (!active || active.id !== session.moveSnapshot.unitId || active.hasActed) return false;

  active.col = session.moveSnapshot.col;
  active.row = session.moveSnapshot.row;
  active.facing = { ...session.moveSnapshot.facing };
  active.hasMoved = false;
  session.moveSnapshot = null;
  session.lastPath = [];
  updateUnitOverlays(session);
  return true;
}

export function hoverAt(session, col, row) {
  session.hoverTile = { col, row };
  const active = getActiveUnit(session);
  if (!active || active.team !== 'player' || session.phase !== 'PLAYING' || active.hasActed) {
    session.preview = null;
    return null;
  }

  const ability = ABILITIES[session.selectedAbilityId];
  if (!ability) {
    session.preview = null;
    return null;
  }

  const inAttackRange = session.attackRange.some((t) => t.col === col && t.row === row);
  if (!inAttackRange) {
    session.preview = null;
    return null;
  }

  session.preview = previewAttack(active, { col, row }, ability, session.map, session.units);
  return session.preview;
}

function syncEnemyStats(session) {
  const enemies = session.units.filter((u) => u.team === 'enemy');
  const defeated = enemies.filter((u) => !u.alive).length;
  session.stats.enemiesTotal = enemies.length;
  session.stats.enemiesDefeated = defeated;
  const alivePlayers = session.units.filter((u) => u.team === 'player' && u.alive).length;
  session.stats.stars = alivePlayers === 4 && session.turn <= 8 ? 3 : alivePlayers >= 3 ? 2 : 1;
}

export function executeAbilityAt(session, col, row) {
  if (session.phase !== 'PLAYING') return null;
  const active = getActiveUnit(session);
  if (!active || active.team !== 'player' || active.hasActed) return null;

  const ability = ABILITIES[session.selectedAbilityId];
  if (!ability) return null;
  const inRange = session.attackRange.some((t) => t.col === col && t.row === row);
  if (!inRange) return null;

  const result = resolveAttack(session, active, { col, row }, ability);
  active.hasActed = true;
  session.moveSnapshot = null;
  session.vfxEvents.push(...result.events);
  session.stats.shotsFired += 1;
  if (result.disp?.triggeredOil || result.disp?.triggeredKeg || result.disp?.chasmKo) {
    session.stats.combosTriggered += 1;
  }

  syncEnemyStats(session);
  const outcome = checkBattleOutcome(session.units);
  if (outcome) {
    session.phase = outcome;
    session.activeUnitId = null;
    if (outcome === 'VICTORY') {
      if (!session.campaignCleared.includes(session.map.id)) {
        session.campaignCleared.push(session.map.id);
      }
      const starsStr = '★'.repeat(session.stats.stars);
      session.lastCallout = `MAP ${session.map.index} CLEARED · TURN ${session.turn} · ${session.stats.enemiesDefeated}/${session.stats.enemiesTotal} ENEMIES DEFEATED · ${starsStr}`;
    }
    updateUnitOverlays(session);
    return result;
  }

  endActiveUnitTurn(session);
  return result;
}

export function endActiveUnitTurn(session) {
  if (session.phase !== 'PLAYING') return null;
  session.moveSnapshot = null;
  session.hoverTile = null;
  session.targetHighlight = null;
  session.preview = null;
  session.lastPath = [];

  const outcome = advanceTurn(session);
  syncEnemyStats(session);
  if (outcome === 'VICTORY') {
    if (!session.campaignCleared.includes(session.map.id)) {
      session.campaignCleared.push(session.map.id);
    }
    const starsStr = '★'.repeat(session.stats.stars);
    session.lastCallout = `MAP ${session.map.index} CLEARED · TURN ${session.turn} · ${session.stats.enemiesDefeated}/${session.stats.enemiesTotal} ENEMIES DEFEATED · ${starsStr}`;
  } else if (outcome === 'DEFEAT') {
    session.lastCallout = `SQUAD OVERRUN ON TURN ${session.turn}`;
  }
  updateUnitOverlays(session);
  return outcome;
}

export function stepEnemyTurn(session) {
  if (session.phase !== 'PLAYING') return null;
  const active = getActiveUnit(session);
  if (!active || active.team !== 'enemy') return null;

  const plan = chooseEnemyAction(active, session);
  if (plan.moveTo && (plan.moveTo.col !== active.col || plan.moveTo.row !== active.row)) {
    active.facing = directionStep(active, plan.moveTo);
    active.col = plan.moveTo.col;
    active.row = plan.moveTo.row;
    active.hasMoved = true;
    session.lastPath = plan.path;
  }

  let resolution = null;
  if (plan.abilityId && plan.targetPos) {
    const ability = ABILITIES[plan.abilityId];
    resolution = resolveAttack(session, active, plan.targetPos, ability);
    active.hasActed = true;
    session.vfxEvents.push(...resolution.events);
  }

  syncEnemyStats(session);
  const outcome = advanceTurn(session);
  if (outcome === 'DEFEAT') {
    session.lastCallout = `SQUAD OVERRUN ON TURN ${session.turn}`;
  }
  updateUnitOverlays(session);
  return { plan, resolution, outcome };
}

/**
 * Configures deterministic real game states for ?shot=1..4 showcase capture and inspection.
 */
export function loadShowcaseShot(session, shotIndex) {
  const shot = Number(shotIndex);

  if (shot === 1) {
    // Map 3 (Limestone Steps), Turn 4, 4/6 enemies remaining, flanked high-ground lethal preview
    loadMap(session, 2, 1001);
    session.turn = 4;
    const vanguard = session.units.find((u) => u.classId === 'vanguard');
    const bulwark = session.units.find((u) => u.classId === 'bulwark');
    const arbalest = session.units.find((u) => u.classId === 'arbalest');
    const sapper = session.units.find((u) => u.classId === 'sapper');

    vanguard.col = 1; vanguard.row = 1; vanguard.facing = { col: 1, row: 1 };
    bulwark.col = 3; bulwark.row = 2; bulwark.facing = { col: -1, row: 0 };
    arbalest.col = 0; arbalest.row = 2; arbalest.facing = { col: 1, row: 0 };
    sapper.col = 4; sapper.row = 5; sapper.facing = { col: 0, row: -1 };

    const enemies = session.units.filter((u) => u.team === 'enemy');
    // 2 defeated, 4 remaining (4/6)
    enemies[4].alive = false; enemies[4].hp = 0;
    enemies[5].alive = false; enemies[5].hp = 0;

    // Skirmisher (hp 14, armor 0) on lower tile (2,2) behind half_cover (2,1) flanked by Bulwark
    const target = enemies.find((e) => e.archetypeId === 'skirmisher');
    target.col = 2; target.row = 2; target.hp = 14; target.facing = { col: 1, row: 0 };
    enemies[0].col = 5; enemies[0].row = 3; // crag_golem
    enemies[1].col = 4; enemies[1].row = 2; // shield_warden
    const otherSkirm = enemies.find((e) => e.archetypeId === 'skirmisher' && e.id !== target.id);
    if (otherSkirm) { otherSkirm.col = 6; otherSkirm.row = 4; }

    session.turnQueue = buildTurnQueue(session.units);
    session.activeUnitId = vanguard.id;
    session.selectedAbilityId = 'lunge';
    syncEnemyStats(session);
    updateUnitOverlays(session);
    hoverAt(session, 2, 2);
    session.lastCallout = session.preview?.calloutText ?? 'FLANK + HIGH GROUND · 92% HIT · -14 HP → KO!';
    return session;
  }

  if (shot === 2) {
    // Map 5 (Cinder Foundry), live Bash -> Oil Slick + Cinder Keg chain detonation
    loadMap(session, 4, 2002);
    session.turn = 3;
    const bulwark = session.units.find((u) => u.classId === 'bulwark');
    const sapper = session.units.find((u) => u.classId === 'sapper');
    const arbalest = session.units.find((u) => u.classId === 'arbalest');
    const vanguard = session.units.find((u) => u.classId === 'vanguard');

    bulwark.col = 4; bulwark.row = 5; bulwark.facing = { col: 0, row: -1 };
    sapper.col = 3; sapper.row = 6; sapper.facing = { col: 1, row: -1 };
    arbalest.col = 1; arbalest.row = 7; arbalest.facing = { col: 1, row: -1 };
    vanguard.col = 6; vanguard.row = 5; vanguard.facing = { col: -1, row: -1 };

    // Sapper's oil slick covering (4,4) and (5,4) next to keg at (4,3)
    session.map.terrain[4][4] = 'oil';
    session.map.terrain[4][5] = 'oil';

    const enemies = session.units.filter((u) => u.team === 'enemy');
    const warden = enemies.find((e) => e.archetypeId === 'shield_warden');
    warden.col = 4; warden.row = 4; warden.hp = 20;

    session.turnQueue = buildTurnQueue(session.units);
    session.activeUnitId = bulwark.id;
    session.selectedAbilityId = 'bash';
    updateUnitOverlays(session);
    resolveAttack(session, bulwark, { col: 4, row: 4 }, ABILITIES.bash);
    syncEnemyStats(session);
    return session;
  }

  if (shot === 3) {
    // Map 4 (Canal Locks), live Arbalest miss across half_cover parapet from low ground (ROLL 64 > 45%)
    let missSeed = 1;
    for (let s = 1; s < 5000; s++) {
      const roll = Math.floor(mulberry32(s + 3 * 977)() * 100) + 1;
      if (roll === 64) {
        missSeed = s;
        break;
      }
    }
    loadMap(session, 3, missSeed);
    session.turn = 2;
    const arbalest = session.units.find((u) => u.classId === 'arbalest');
    const bulwark = session.units.find((u) => u.classId === 'bulwark');
    const sapper = session.units.find((u) => u.classId === 'sapper');
    const vanguard = session.units.find((u) => u.classId === 'vanguard');

    arbalest.col = 1; arbalest.row = 3; arbalest.facing = { col: 1, row: -1 };
    bulwark.col = 3; bulwark.row = 6; bulwark.facing = { col: 0, row: -1 };
    sapper.col = 4; sapper.row = 7; sapper.facing = { col: 0, row: -1 };
    vanguard.col = 5; vanguard.row = 6; vanguard.facing = { col: 0, row: -1 };

    const enemies = session.units.filter((u) => u.team === 'enemy');
    const warden = enemies.find((e) => e.archetypeId === 'shield_warden');
    // Shield Warden at (3,2) elev 1 behind (2,2) half_cover parapet, facing toward Arbalest
    warden.col = 3; warden.row = 2; warden.facing = { col: -1, row: 0 };

    session.turnQueue = buildTurnQueue(session.units);
    session.activeUnitId = arbalest.id;
    session.selectedAbilityId = 'pierce_shot';
    updateUnitOverlays(session);
    resolveAttack(session, arbalest, { col: 3, row: 2 }, ABILITIES.pierce_shot);
    session.targetHighlight = { col: 3, row: 2 };
    syncEnemyStats(session);
    return session;
  }

  if (shot === 4) {
    // Victory state after clearing Map 3 (Limestone Steps) on Turn 6
    loadMap(session, 2, 4004);
    session.turn = 6;
    const bulwark = session.units.find((u) => u.classId === 'bulwark');
    const arbalest = session.units.find((u) => u.classId === 'arbalest');
    const sapper = session.units.find((u) => u.classId === 'sapper');
    const vanguard = session.units.find((u) => u.classId === 'vanguard');

    bulwark.col = 4; bulwark.row = 4;
    arbalest.col = 2; arbalest.row = 3;
    sapper.col = 5; sapper.row = 5;
    vanguard.col = 4; vanguard.row = 2;

    for (const u of session.units) {
      if (u.team === 'enemy') {
        u.alive = false;
        u.hp = 0;
      }
    }
    session.phase = 'VICTORY';
    session.activeUnitId = null;
    session.campaignCleared = ['windmill_ridge', 'basalt_bridge', 'limestone_steps'];
    syncEnemyStats(session);
    session.stats.stars = 3;
    session.lastCallout = 'MAP 3 CLEARED · TURN 6 · 6/6 ENEMIES DEFEATED · ★★★';
    updateUnitOverlays(session);
    return session;
  }

  return session;
}
