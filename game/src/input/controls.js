/**
 * Unified mouse and keyboard controls for QUARRYWATCH: Basalt & Brass.
 */
import { ABILITIES } from '../data/abilities.js';
import {
  cycleReadyUnit, endActiveUnitTurn, executeAbilityAt, getActiveUnit, hoverAt,
  loadMap, moveActiveUnit, nextMap, restartMap, selectAbility, undoMove,
} from '../state/battleSession.js';
import { GRID_SIZE, screenToGrid } from '../tactics/gridMath.js';
import { tileKey } from '../tactics/pathfinding.js';
import { BOARD_CAMERA } from '../render/boardRenderer.js';
import { isMuted, playBash, playBolt, playExplosion, playHit, playMiss, playStep, playVictory, setMuted, unlockAudio } from '../audio/soundEngine.js';

function playSfx(res, ab) {
  if (!res) return;
  if (!res.hit) return playMiss();
  if (res.disp?.triggeredKeg || res.disp?.triggeredOil || (ab?.aoeRadius ?? 0) > 0) playExplosion();
  else if (ab?.knockback || ab?.pull) playBash();
  else if ((ab?.range ?? 1) > 2) playBolt();
  else playHit();
}

export function attachControls(canvas, session, uiState) {
  const coords = (ev) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((ev.clientX - r.left) / r.width) * canvas.width, y: ((ev.clientY - r.top) / r.height) * canvas.height };
  };

  function fireAt(col, row) {
    const active = getActiveUnit(session), ab = active ? ABILITIES[session.selectedAbilityId] : null;
    const res = executeAbilityAt(session, col, row);
    if (!res) return false;
    playSfx(res, ab);
    uiState.calloutTimer = 2.6;
    if (session.phase === 'VICTORY') playVictory();
    return true;
  }

  function resetMap(fn, arg) {
    uiState.mapDrawerOpen = false;
    uiState.calloutTimer = 0;
    fn(session, arg, session.seed);
  }

  function actRegion({ action, payload }) {
    if (action === 'selectAbility') {
      selectAbility(session, payload);
      const u = getActiveUnit(session);
      if (ABILITIES[payload]?.targeting === 'self' && u) hoverAt(session, u.col, u.row);
    } else if (action === 'cycle') cycleReadyUnit(session);
    else if (action === 'undo') undoMove(session);
    else if (action === 'endTurn') endActiveUnitTurn(session);
    else if (action === 'restart' || action === 'replay') resetMap(restartMap);
    else if (action === 'nextMap') resetMap(nextMap);
    else if (action === 'selectMap') resetMap(loadMap, payload);
    else if (action === 'toggleMapMenu') uiState.mapDrawerOpen = !uiState.mapDrawerOpen;
    else if (action === 'mute') uiState.isMuted = setMuted(!isMuted());
    else if (action === 'focusUnit') {
      const u = getActiveUnit(session);
      let g = 0;
      while (u && !u.hasMoved && !u.hasActed && session.activeUnitId !== payload.id && g++ < 6) cycleReadyUnit(session);
    }
  }

  canvas.addEventListener('mousemove', (ev) => {
    if (session.phase !== 'PLAYING' || uiState.mapDrawerOpen) return;
    const { x, y } = coords(ev);
    const tile = screenToGrid(x, y, session.map, BOARD_CAMERA);
    if (tile) hoverAt(session, tile.col, tile.row);
  });

  canvas.addEventListener('click', (ev) => {
    unlockAudio();
    const { x, y } = coords(ev);
    for (let i = uiState.hudRegions.length - 1; i >= 0; i--) {
      const r = uiState.hudRegions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return actRegion(r);
    }
    if (uiState.mapDrawerOpen) { uiState.mapDrawerOpen = false; return; }
    if (session.phase !== 'PLAYING') return;
    const tile = screenToGrid(x, y, session.map, BOARD_CAMERA), active = getActiveUnit(session);
    if (!tile || !active || active.team !== 'player') return;
    if (!active.hasActed && session.attackRange.some((t) => t.col === tile.col && t.row === tile.row)) fireAt(tile.col, tile.row);
    else if (!active.hasMoved && session.moveRange.has(tileKey(tile.col, tile.row)) && moveActiveUnit(session, tile.col, tile.row)) playStep();
    else hoverAt(session, tile.col, tile.row);
  });

  canvas.addEventListener('contextmenu', (ev) => {
    ev.preventDefault(); uiState.mapDrawerOpen = false; session.hoverTile = null; session.preview = null;
  });

  window.addEventListener('keydown', (ev) => {
    unlockAudio();
    const k = ev.key.toLowerCase();
    if (k === 'm') { uiState.isMuted = setMuted(!isMuted()); return; }
    if (k === 'r') { resetMap(restartMap); return; }
    if (k === 'escape') { uiState.mapDrawerOpen = false; session.hoverTile = null; session.preview = null; return; }

    if (session.phase !== 'PLAYING' || uiState.mapDrawerOpen) {
      if (k >= '1' && k <= '8') resetMap(loadMap, Number(k) - 1);
      else if (k === ' ' || k === 'enter') {
        ev.preventDefault();
        if (session.phase === 'VICTORY') resetMap(nextMap);
        else if (session.phase === 'DEFEAT') resetMap(restartMap);
      }
      return;
    }

    const active = getActiveUnit(session);
    if (k === 'tab') { ev.preventDefault(); cycleReadyUnit(session); }
    else if (k === 'z') undoMove(session);
    else if (k === ' ') { ev.preventDefault(); endActiveUnitTurn(session); }
    else if ((k === '1' || k === '2') && active?.team === 'player') {
      const id = active.abilities[Number(k) - 1];
      if (id) selectAbility(session, id);
    } else if (k === 'enter' && active?.team === 'player' && session.hoverTile) {
      ev.preventDefault();
      const h = session.hoverTile;
      if (session.attackRange.some((t) => t.col === h.col && t.row === h.row)) fireAt(h.col, h.row);
      else if (session.moveRange.has(tileKey(h.col, h.row)) && moveActiveUnit(session, h.col, h.row)) playStep();
    } else {
      const d = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] }[k];
      if (!d) return;
      ev.preventDefault();
      const b = session.hoverTile ?? (active ? { col: active.col, row: active.row } : { col: 4, row: 4 });
      hoverAt(session, Math.max(0, Math.min(GRID_SIZE - 1, b.col + d[0])), Math.max(0, Math.min(GRID_SIZE - 1, b.row + d[1])));
    }
  });
}
