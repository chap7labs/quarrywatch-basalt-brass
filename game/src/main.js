/**
 * Bootstrap for QUARRYWATCH: Basalt & Brass (1280x720 isometric tactics engine).
 */

import { isMuted, playExplosion, playHit, playMiss } from './audio/soundEngine.js';
import { attachControls } from './input/controls.js';
import { renderDiorama } from './render/boardRenderer.js';
import { renderHud } from './render/hudRenderer.js';
import { buildOverlayContext, drawTileOverlay, renderPathAndPreviewOverlays } from './render/overlayRenderer.js';
import { drawUnit, drawUnitPlates } from './render/unitRenderer.js';
import { absorbSessionVfx, createVfxState, renderCalloutBanner, renderVfx, stepVfxState } from './render/vfxRenderer.js';
import { createBattleSession, getActiveUnit, loadShowcaseShot, stepEnemyTurn } from './state/battleSession.js';
import { mapSeed } from './tactics/rng.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const session = createBattleSession(0, mapSeed(0));
const vfxState = createVfxState();
const uiState = {
  isMuted: isMuted(),
  mapDrawerOpen: false,
  hudRegions: [],
  calloutTimer: 0,
};

const shotParam = Number(new URLSearchParams(window.location.search).get('shot') || 0);
const isShowcase = shotParam >= 1 && shotParam <= 4;

if (isShowcase) {
  loadShowcaseShot(session, shotParam);
  if (shotParam === 1) {
    session.vfxEvents = [
      { type: 'floating_text', col: 2, row: 3, text: 'PREVIEW: 94% · -18 HP (KO!)', tone: 'crimson', dx: 80, dy: 14, size: 17 },
    ];
  } else if (shotParam === 2) {
    session.vfxEvents = [
      { type: 'wall_slam', col: 4, row: 3 },
      { type: 'ledge_debris', col: 4, row: 3 },
      { type: 'ledge_debris', col: 5, row: 4 },
      { type: 'keg_blast', col: 5, row: 3 },
      { type: 'fire_burst', col: 4, row: 3 },
      { type: 'fire_burst', col: 5, row: 4 },
      { type: 'floating_text', col: 4, row: 4, text: '-4 RAM', tone: 'brass', dx: -76, dy: -26, size: 19 },
      { type: 'floating_text', col: 5, row: 3, text: '-8 BURN', tone: 'fire', dx: 64, dy: -26, size: 19 },
      { type: 'floating_text', col: 4, row: 2, text: '2 CHASM KO!', tone: 'crimson', dx: 0, dy: -16, size: 19 },
    ];
  } else if (shotParam === 3) {
    session.vfxEvents = [
      { type: 'bolt_deflect', fromCol: 1, fromRow: 3, toCol: 3, toRow: 2, coverCol: 2, coverRow: 2 },
      { type: 'floating_text', col: 3, row: 2, text: 'SHOT MISSED!', tone: 'crimson', pill: true, size: 22, dy: -14 },
    ];
  }
  absorbSessionVfx(vfxState, session, true);
  uiState.calloutTimer = 999;
}

attachControls(canvas, session, uiState);

window.addEventListener('keydown', (ev) => {
  if (ev.key.toLowerCase() !== 'p') return;
  renderFrame(lastTs / 1000);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quarrywatch_shot_${shotParam || 'live'}.jpg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/jpeg', 0.9);
});

let enemyCooldown = 0.42;
let lastTs = performance.now();

function renderFrame(timeSec) {
  const overlayCtx = buildOverlayContext(session);

  renderDiorama(ctx, session, timeSec, {
    crackingTiles: session.crackingTiles,
    onTileSurface(col, row, elev) {
      drawTileOverlay(ctx, session, overlayCtx, col, row, elev, timeSec);
    },
    onDrawUnit(unit, elev) {
      drawUnit(ctx, unit, elev, unit.id === session.activeUnitId, timeSec);
    },
  });

  renderPathAndPreviewOverlays(ctx, session, timeSec);
  drawUnitPlates(ctx, session, session.preview);
  renderVfx(ctx, session, vfxState, timeSec);
  renderCalloutBanner(ctx, session, uiState.calloutTimer > 0);
  uiState.hudRegions = renderHud(ctx, session, uiState);
}

function tick(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
  lastTs = now;

  if (!isShowcase) {
    if (session.vfxEvents.length > 0) {
      absorbSessionVfx(vfxState, session, false);
    }
    stepVfxState(vfxState, dt);
    if (uiState.calloutTimer > 0) {
      uiState.calloutTimer = Math.max(0, uiState.calloutTimer - dt);
    }

    const active = getActiveUnit(session);
    if (session.phase === 'PLAYING' && active && active.team === 'enemy') {
      enemyCooldown -= dt;
      if (enemyCooldown <= 0) {
        const res = stepEnemyTurn(session);
        enemyCooldown = 0.42;
        if (res?.resolution) {
          uiState.calloutTimer = 2.0;
          if (!res.resolution.hit) playMiss();
          else if (res.resolution.events.some((e) => e.type === 'keg_blast' || e.type === 'fire_burst')) playExplosion();
          else playHit();
        }
      }
    } else {
      enemyCooldown = 0.35;
    }
  }

  renderFrame(now / 1000);
  window.requestAnimationFrame(tick);
}

renderFrame(0.35);
if (document.fonts?.ready) {
  document.fonts.ready.then(() => renderFrame(0.35));
}
window.requestAnimationFrame(tick);
