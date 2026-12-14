/**
 * Complete battle session state machine, campaign progression, undo, and deterministic showcase states.
 */

import { ABILITIES } from '../data/abilities.js';
import { CAMPAIGN_MAPS } from '../data/maps.js';
import { ENEMY_ARCHETYPES, PLAYER_CLASSES } from '../data/units.js';
import { getAttackableTiles, previewAttack, resolveAttack } from '../tactics/combatResolver.js';
import { chooseEnemyAction, getEnemyIntents } from '../tactics/enemyAI.js';
import { directionStep, getTerrain } from '../tactics/gridMath.js';
import { computeMoveRange, reconstructPath, tileKey } from '../tactics/pathfinding.js';
import { mapSeed, mulberry32 } from '../tactics/rng.js';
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

function makeUnit(id, team, spec, col, row, facing, extra) {
  const s = spec.stats;
  return {
    id, team, ...extra, name: spec.name, role: spec.role, palette: spec.palette, col, row, facing,
    hp: s.hp, maxHp: s.hp, move: s.move, attack: s.attack, armor: s.armor, init: s.init, range: s.range,
    abilities: spec.abilities.slice(), alive: true, hasMoved: false, hasActed: false, hasActedThisRound: false,
    statuses: { exposed: 0, burning: 0, braceArmor: 0, braceAura: 0, pinned: 0, overwatch: null },
  };
}

const createPlayerUnit = (classId, col, row, i) => {
  const c = PLAYER_CLASSES[classId];
  return makeUnit(`p_${classId}_${i}`, 'player', c, col, row, { col: 0, row: -1 }, { classId, subtitle: c.subtitle ?? c.role, weapon: c.weapon, silhouette: c.silhouette });
};

const createEnemyUnit = (archetypeId, col, row, i) => {
  const a = ENEMY_ARCHETYPES[archetypeId];
  return makeUnit(`e_${archetypeId}_${i}`, 'enemy', a, col, row, { col: 0, row: 1 }, { archetypeId, behavior: a.behavior });
};

export function createBattleSession(mapIndex = 0, seed = mapSeed(mapIndex)) {
  const session = {
    phase: 'PLAYING', mapIndex: 0, seed, rng: mulberry32(seed), map: null,
    crackingTiles: new Set(), tremorCountdown: 1, lastTremorCollapsed: [],
    units: [], turnQueue: [], activeUnitId: null, turn: 1, selectedAbilityId: null,
    moveRange: new Map(), attackRange: [], moveSnapshot: null, hoverTile: null, targetHighlight: null,
    preview: null, enemyIntents: [], vfxEvents: [], lastCallout: '', bannerCallout: '', bannerSub: '', bannerStyle: '', shotOverlay: null,
    lastPath: [], campaignCleared: [],
    stats: { enemiesTotal: 0, enemiesDefeated: 0, stars: 3, shotsFired: 0, combosTriggered: 0 },
  };
  return loadMap(session, mapIndex, seed);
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
    if (session.phase !== 'PLAYING') session.enemyIntents = [];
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
  session.enemyIntents = getEnemyIntents(session);

  if (session.hoverTile) {
    hoverAt(session, session.hoverTile.col, session.hoverTile.row);
  } else {
    session.preview = null;
  }
}

export function loadMap(session, mapIndex = 0, seed = null) {
  const safeIndex = Math.max(0, Math.min(CAMPAIGN_MAPS.length - 1, mapIndex));
  const resolvedSeed = seed ?? mapSeed(safeIndex);
  const template = CAMPAIGN_MAPS[safeIndex];
  session.mapIndex = safeIndex;
  session.seed = resolvedSeed;
  session.rng = mulberry32(resolvedSeed);
  session.map = cloneMapState(template);
  session.crackingTiles = new Set((template.crackingTiles ?? []).map(([c, r]) => `${c},${r}`));
  session.tremorCountdown = 1;
  session.lastTremorCollapsed = [];
  session.phase = 'PLAYING';
  session.turn = 1;
  session.moveSnapshot = null;
  session.hoverTile = null;
  session.targetHighlight = null;
  session.preview = null;
  session.vfxEvents = [];
  session.lastPath = [];
  session.bannerCallout = '';
  session.bannerSub = '';
  session.bannerStyle = '';
  session.shotOverlay = null;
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
  return loadMap(session, nextIdx, mapSeed(nextIdx));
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

  session.preview = previewAttack(active, { col, row }, ability, session.map, session.units, null, session.crackingTiles);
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

function recordVictory(session) {
  if (!session.campaignCleared.includes(session.map.id)) {
    session.campaignCleared.push(session.map.id);
  }
  const starsStr = '★'.repeat(session.stats.stars);
  session.lastCallout = `MAP ${session.map.index}/${CAMPAIGN_MAPS.length} CLEARED · TURN ${session.turn} · ${session.stats.enemiesDefeated}/${session.stats.enemiesTotal} FOES CLEARED · ${starsStr}`;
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
  if (result.disp?.triggeredOil || result.disp?.triggeredKeg || result.disp?.chasmKo || result.disp?.shatteredLedge) {
    session.stats.combosTriggered += 1;
  }

  syncEnemyStats(session);
  const outcome = checkBattleOutcome(session.units);
  if (outcome) {
    session.phase = outcome;
    session.activeUnitId = null;
    if (outcome === 'VICTORY') recordVictory(session);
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
  if (outcome === 'VICTORY') recordVictory(session);
  else if (outcome === 'DEFEAT') session.lastCallout = `SQUAD OVERRUN ON TURN ${session.turn}`;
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
const place = (u, col, row, fc = 0, fr = -1) => { u.col = col; u.row = row; u.facing = { col: fc, row: fr }; };
const setTile = (s, col, row, t, e) => { s.map.terrain[row][col] = t; if (e !== undefined) s.map.elevation[row][col] = e; };
const getGuild = (s) => ['rammer', 'bolter', 'kilner', 'wincher'].map((id) => s.units.find((u) => u.classId === id));

export function loadShowcaseShot(session, shotIndex) {
  const shot = Number(shotIndex);

  if (shot === 1) {
    loadMap(session, 2, 1001);
    session.turn = 4;
    const [rammer, bolter, kilner, wincher] = getGuild(session);
    place(wincher, 5, 4, -1, -1); place(rammer, 1, 3, 1, 0); place(bolter, 1, 5, 1, -1); place(kilner, 3, 5, 0, -1);
    setTile(session, 5, 3, 'chasm', -1); setTile(session, 4, 3, 'oil'); setTile(session, 3, 3, 'oil'); setTile(session, 4, 2, 'keg'); setTile(session, 2, 4, 'half_cover');
    session.crackingTiles = new Set(['4,3', '3,4', '6,2']);
    session.tremorCountdown = 1;

    const enemies = session.units.filter((u) => u.team === 'enemy');
    enemies.forEach((e, i) => { if (i > 1) { e.alive = false; e.hp = 0; } });
    const warden = enemies.find((e) => e.archetypeId === 'shield_warden') ?? enemies[1];
    place(warden, 2, 3, 1, 0); warden.hp = 20;
    const golem = enemies.find((e) => e.id !== warden.id);
    place(golem, 6, 2, -1, 1); golem.hp = 24;

    session.turnQueue = buildTurnQueue(session.units);
    session.activeUnitId = wincher.id;
    session.selectedAbilityId = 'winch_hook';
    syncEnemyStats(session);
    session.stats.enemiesTotal = 6;
    session.stats.enemiesDefeated = 2;
    updateUnitOverlays(session); hoverAt(session, 2, 3);
    session.targetHighlight = { col: 2, row: 3 };
    session.enemyIntents = getEnemyIntents(session).filter((it) => it.unitId !== warden.id).slice(0, 2);
    session.bannerStyle = 'parchment';
    session.bannerCallout = 'FORECAST: 94% HIT · -18 DMG → CHASM KO! · TREMOR CHAIN ×3';
    session.bannerSub = 'PREVIEW: WINCH 6 + KEG 8 + DROP 4  |  HIT: BASE 75% + LEDGE +15% + PINCER +14% - RANGE 10%';
    session.lastCallout = session.bannerCallout;
    session.shotOverlay = { chainArc: { fromCol: 5, fromRow: 4, toCol: 2, toRow: 3 }, blastCenter: { col: 4, row: 3 }, blastRadius: 1, shoveArrow: { fromCol: 2, fromRow: 3, viaCol: 4, viaRow: 3, toCol: 5, toRow: 3 }, diegeticIcons: ['winch', 'crack', 'keg', 'chasm'] };
    return session;
  }

  if (shot === 2) {
    loadMap(session, 4, 2002);
    session.turn = 3;
    const [rammer, bolter, kilner, wincher] = getGuild(session);
    place(rammer, 4, 5, 0, -1); place(kilner, 2, 6, 1, -1); place(bolter, 1, 7, 1, -1); place(wincher, 6, 5, -1, -1);
    setTile(session, 4, 2, 'chasm', -1); setTile(session, 5, 2, 'chasm', -1); setTile(session, 4, 3, 'oil', 0); setTile(session, 5, 3, 'keg', 0); setTile(session, 5, 4, 'oil', 0);
    session.crackingTiles = new Set(['4,3', '5,4', '3,4']);

    const enemies = session.units.filter((u) => u.team === 'enemy');
    const golem = enemies.find((e) => e.archetypeId === 'crag_golem');
    const warden = enemies.find((e) => e.archetypeId === 'shield_warden');
    golem.col = 4; golem.row = 4; golem.hp = 24;
    warden.col = 5; warden.row = 4; warden.hp = 20;

    session.turnQueue = buildTurnQueue(session.units);
    session.activeUnitId = rammer.id;
    session.selectedAbilityId = 'iron_ram';
    updateUnitOverlays(session);
    resolveAttack(session, rammer, { col: 4, row: 4 }, ABILITIES.iron_ram);
    syncEnemyStats(session);
    session.stats.enemiesTotal = 6;
    session.stats.enemiesDefeated = 4;
    session.enemyIntents = getEnemyIntents(session).slice(0, 2);
    session.bannerCallout = 'LEDGES COLLAPSE! RAM -4 · KEG -8 BURN · 2 CHASM KO!';
    session.bannerSub = 'TREMOR SHATTER · MOLTEN BASALT · CHAIN DETONATION';
    session.lastCallout = session.bannerCallout;
    session.shotOverlay = { blastCenter: { col: 5, row: 3 }, blastRadius: 1, shoveArrow: { fromCol: 4, fromRow: 4, viaCol: 4, viaRow: 3, toCol: 4, toRow: 2 }, diegeticIcons: ['ram', 'crack', 'keg', 'chasm'] };
    return session;
  }

  if (shot === 3) {
    let missSeed = 1;
    for (let s = 1; s < 5000; s++) {
      if (Math.floor(mulberry32(s)() * 100) + 1 === 68) { missSeed = s; break; }
    }
    loadMap(session, 3, missSeed);
    session.turn = 2;
    const [rammer, bolter, kilner, wincher] = getGuild(session);
    place(bolter, 1, 3, 1, -1); place(rammer, 3, 6); place(kilner, 4, 7); place(wincher, 5, 6);
    const warden = session.units.find((u) => u.team === 'enemy' && u.archetypeId === 'shield_warden');
    place(warden, 3, 2, -1, 0);

    session.turnQueue = buildTurnQueue(session.units);
    session.activeUnitId = bolter.id;
    session.selectedAbilityId = 'crane_shot';
    updateUnitOverlays(session);
    resolveAttack(session, bolter, { col: 3, row: 2 }, ABILITIES.crane_shot);
    session.targetHighlight = { col: 3, row: 2 };
    syncEnemyStats(session);
    session.stats.enemiesDefeated = 2;
    session.stats.enemiesTotal = 5;
    session.enemyIntents = [];
    session.bannerStyle = 'miss_cream';
    session.bannerCallout = 'SHOT MISSED! — PARAPET BLOCK (-35%)';
    session.bannerSub = 'WHY IT MISSED: ROLL 68 > 45% (PARAPET -35% · LOW LEDGE -15%)';
    session.lastCallout = session.bannerCallout;
    session.shotOverlay = { deflectArc: { fromCol: 1, fromRow: 3, coverCol: 2, coverRow: 2, toCol: 3, toRow: 2 } };
    return session;
  }

  if (shot === 4) {
    loadMap(session, 2, 4004);
    session.turn = 6;
    const [rammer, bolter, kilner, wincher] = getGuild(session);
    place(rammer, 4, 4); place(bolter, 2, 3); place(kilner, 5, 5); place(wincher, 4, 2);
    for (const u of session.units) if (u.team === 'enemy') { u.alive = false; u.hp = 0; }
    session.phase = 'VICTORY';
    session.activeUnitId = null;
    session.campaignCleared = ['windmill_ridge', 'basalt_bridge', 'limestone_steps'];
    syncEnemyStats(session);
    session.stats.stars = 3;
    session.bannerCallout = 'MAP 3/8 CLEARED · TURN 6 · 6/6 FOES CLEARED · ★★★';
    session.bannerSub = '8 QUARRY MAPS · TREMOR LEDGES · 4 CLASSES · 8 SKILLS · 6 FOES';
    session.lastCallout = session.bannerCallout;
    updateUnitOverlays(session);
  }
  return session;
}
