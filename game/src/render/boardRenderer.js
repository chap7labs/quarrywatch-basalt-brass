/** Isometric 3D terraced quarry diorama renderer with 8 biome palettes and terrain props. */
import { getElevation, getTerrain, gridToScreen, GRID_SIZE, inBounds } from '../tactics/gridMath.js';

export const BOARD_CAMERA = { tileW: 76, tileH: 38, elevStep: 18, zoom: 1, originX: 670, originY: 196 };

export const BIOME_THEMES = {
  limestone: {
    label: 'LIMESTONE QUARRY', skyTop: '#d8e7f2', skyBot: '#edf2e6', skyLow: '#c5d1d8', sunGlow: 'rgba(255,236,179,.46)', horizon: '#9aaab8',
    topElev: ['#ebe1c5', '#f5eed8', '#fffaf0'], topRim: '#ffffff', leftFace: '#687b91', rightFace: '#485a6f', mortar: 'rgba(48,60,76,.38)',
    chasmTop: '#222e3c', chasmGlow: 'rgba(255,196,112,.22)', chasmType: 'void', lit: 1,
  },
  foundry: {
    label: 'SMELTING FOUNDRY', skyTop: '#241112', skyBot: '#140b0e', skyLow: '#090608', sunGlow: 'rgba(255,90,31,.28)', horizon: '#3a1a16',
    topElev: ['#3a3236', '#4d4246', '#615356'], topRim: '#9c8783', leftFace: '#2e2629', rightFace: '#1e181b', mortar: 'rgba(12,8,9,.52)',
    chasmTop: '#2b0903', chasmGlow: 'rgba(255,90,31,.72)', chasmType: 'magma',
  },
  canal: {
    label: 'FLOODED SLUICES', skyTop: '#bedfe8', skyBot: '#d9eef2', skyLow: '#94b8c4', sunGlow: 'rgba(180,242,248,.34)', horizon: '#6e94a3',
    topElev: ['#c8dde1', '#dcecef', '#eef7f8'], topRim: '#ffffff', leftFace: '#5b7888', rightFace: '#3f5968', mortar: 'rgba(32,54,66,.36)',
    chasmTop: '#0a5e72', chasmGlow: 'rgba(56,217,232,.56)', chasmType: 'water', lit: 1,
  },
  ridge: {
    label: 'HIGHLAND RIDGE', skyTop: '#2c241b', skyBot: '#14171d', sunGlow: 'rgba(245,184,102,.17)', horizon: '#4a3a2a',
    topElev: ['#b89d79', '#c8af8c', '#dac3a0'], topRim: '#edd9ba', leftFace: '#8c7253', rightFace: '#6b553c', mortar: 'rgba(56,42,26,.34)',
    chasmTop: '#16171d', chasmGlow: 'rgba(148,163,184,.18)', chasmType: 'void',
  },
  basalt: {
    label: 'BASALT SPAN', skyTop: '#1b202b', skyBot: '#0e1015', sunGlow: 'rgba(239,108,60,.16)', horizon: '#2d3342',
    topElev: ['#4e5666', '#606a7d', '#758196'], topRim: '#99a6bd', leftFace: '#3a414f', rightFace: '#292e39', mortar: 'rgba(15,19,26,.48)',
    chasmTop: '#260e0a', chasmGlow: 'rgba(234,88,12,.45)', chasmType: 'magma',
  },
  cistern: {
    label: 'SALT BASIN', skyTop: '#1d292d', skyBot: '#10161a', sunGlow: 'rgba(216,242,244,.16)', horizon: '#314247',
    topElev: ['#b8c6c9', '#cbd8da', '#dee9eb'], topRim: '#f3f9fa', leftFace: '#839599', rightFace: '#627377', mortar: 'rgba(42,60,66,.28)',
    chasmTop: '#14323b', chasmGlow: 'rgba(103,232,249,.28)', chasmType: 'water',
  },
  viaduct: {
    label: 'IRON VIADUCT', skyTop: '#1d2129', skyBot: '#0e1116', sunGlow: 'rgba(212,168,79,.15)', horizon: '#2d333e',
    topElev: ['#616773', '#747b89', '#8a92a1'], topRim: '#aeb6c4', leftFace: '#484d58', rightFace: '#343841', mortar: 'rgba(18,22,28,.46)',
    chasmTop: '#12151c', chasmGlow: 'rgba(100,116,139,.2)', chasmType: 'void',
  },
  keep: {
    label: 'CITADEL KEEP', skyTop: '#221c2a', skyBot: '#0e0f15', sunGlow: 'rgba(234,179,8,.18)', horizon: '#352f42',
    topElev: ['#545061', '#686377', '#7f7891'], topRim: '#b39c64', leftFace: '#3e3a48', rightFace: '#2b2833', mortar: 'rgba(18,16,24,.46)',
    chasmTop: '#130e18', chasmGlow: 'rgba(217,119,6,.34)', chasmType: 'magma',
  },
};

export const getBiomeTheme = (b) => BIOME_THEMES[b] ?? BIOME_THEMES.limestone;
export const tileDiamond = (x, y, hw, hh) => [{ x, y: y - hh }, { x: x + hw, y }, { x, y: y + hh }, { x: x - hw, y }];

function poly(ctx, pts, fill, stroke = null, lw = 1) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function ell(ctx, x, y, rx, ry, fill, stroke = null, lw = 1.4) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

export function renderBoardBackdrop(ctx, map, t) {
  const th = getBiomeTheme(map.biome);
  const sky = ctx.createLinearGradient(0, 0, 0, 720);
  sky.addColorStop(0, th.skyTop); sky.addColorStop(0.52, th.skyBot); sky.addColorStop(1, th.skyLow ?? '#090b0f');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 1280, 720);
  const sun = ctx.createRadialGradient(240, 110, 24, 380, 200, 680);
  sun.addColorStop(0, th.sunGlow); sun.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, 1280, 720);
  ctx.save(); ctx.fillStyle = th.horizon; ctx.globalAlpha = th.lit ? 0.36 : 0.28; ctx.beginPath();
  [[0, 255], [90, 215], [160, 215], [210, 170], [310, 170], [360, 138], [460, 138], [520, 182], [790, 182], [860, 146], [970, 146], [1040, 186], [1160, 162], [1280, 212], [1280, 720], [0, 720]]
    .forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath(); ctx.fill();
  if (th.lit) {
    const mist = ctx.createLinearGradient(0, 180, 0, 390);
    mist.addColorStop(0, 'rgba(255,250,235,0)'); mist.addColorStop(0.5, 'rgba(255,244,218,0.42)'); mist.addColorStop(1, 'rgba(216,231,242,0)');
    ctx.globalAlpha = 1; ctx.fillStyle = mist; ctx.fillRect(0, 180, 1280, 210);
  }
  ctx.restore();
  ctx.fillStyle = th.lit ? 'rgba(255,250,220,0.45)' : 'rgba(255,228,180,0.16)';
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.arc(((i * 197 + t * (6 + (i % 4) * 2)) % 1260) + 10, 95 + ((i * 89 + Math.sin(t * 0.7 + i) * 14) % 520), 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawChasm(ctx, col, row, th, cam, t) {
  const hw = cam.tileW * 0.5, hh = cam.tileH * 0.5, c = gridToScreen(col, row, 0, cam), pts = tileDiamond(c.x, c.y + 11.7, hw, hh);
  poly(ctx, pts, th.chasmTop, 'rgba(0,0,0,0.58)');
  if (th.chasmType === 'void') return poly(ctx, pts, th.chasmGlow);
  const p = Math.sin(t * 2.3 + col * 0.9 + row) * 0.5 + 0.5, w = th.chasmType === 'water';
  poly(ctx, pts, w ? `rgba(14,140,163,${0.62 + p * 0.18})` : `rgba(255,90,31,${0.48 + p * 0.28})`);
  ctx.save();
  ctx.strokeStyle = w ? `rgba(56,217,232,${0.75 + p * 0.22})` : `rgba(255,183,3,${0.82 + p * 0.18})`;
  ctx.lineWidth = w ? 1.8 : 2.1;
  ctx.beginPath(); ctx.moveTo(c.x - hw * 0.48, c.y + 11); ctx.quadraticCurveTo(c.x - 4, c.y + (w ? 7.5 : 15), c.x + hw * 0.42, c.y + (w ? 10 : 12)); ctx.stroke();
  ctx.strokeStyle = w ? 'rgba(224,250,255,0.65)' : 'rgba(254,240,138,0.8)'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(c.x - hw * 0.22, c.y + 15); ctx.lineTo(c.x + hw * 0.2, c.y + 14); ctx.stroke();
  ctx.restore();
}

function drawCrackingLedge(ctx, sk, c, t, showBadge = true) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const pulse = 0.8 + Math.sin(t * 5 + c.x * 0.05) * 0.2;
  const crack = (pts) => {
    ctx.strokeStyle = `rgba(255,90,31,${0.88 * pulse})`; ctx.lineWidth = 4.2;
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.7; ctx.stroke();
  };
  crack([[c.x - 18, c.y - 4], [c.x - 5, c.y + 1], [c.x + 4, c.y - 2], [c.x + 16, c.y + 5]]);
  crack([[c.x - 5, c.y + 1], [c.x - 10, c.y + 10], [c.x - 6, c.y + Math.min(sk - 3, 24)]]);
  crack([[c.x + 4, c.y - 2], [c.x + 12, c.y + 11], [c.x + 15, c.y + Math.min(sk - 4, 21)]]);
  [[-11, 13], [0, 17], [12, 12], [20, 4]].forEach(([dx, dy], i) => { ctx.fillStyle = i % 2 ? '#ff5a1f' : '#fef08a'; ctx.fillRect(c.x + dx - 1.5, c.y + dy - 1.5, 3, 3); });
  if (showBadge) {
    const bx = c.x + 14, by = c.y + 4;
    ctx.fillStyle = '#111827'; ctx.strokeStyle = '#ff5a1f'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(bx - 19, by - 7, 38, 13, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fef08a'; ctx.font = '800 8.5px "Segoe UI",system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('DROP!', bx - 3, by);
    poly(ctx, [[bx + 12, by - 2], [bx + 16, by - 2], [bx + 14, by + 3]], '#ff5a1f');
  }
  ctx.restore();
}

function drawStone(ctx, map, col, row, elev, th, cam, isCracking, t, showDropBadge = true) {
  const hw = cam.tileW * 0.5, hh = cam.tileH * 0.5, sk = 24 + elev * cam.elevStep, c = gridToScreen(col, row, elev, cam), top = tileDiamond(c.x, c.y, hw, hh);
  poly(ctx, [top[3], top[2], { x: top[2].x, y: top[2].y + sk }, { x: top[3].x, y: top[3].y + sk }], th.leftFace, th.mortar);
  poly(ctx, [top[2], top[1], { x: top[1].x, y: top[1].y + sk }, { x: top[2].x, y: top[2].y + sk }], th.rightFace, th.mortar);
  for (let s = 1; s <= elev; s++) {
    const sy = s * cam.elevStep;
    ctx.strokeStyle = th.lit ? 'rgba(20,30,45,0.34)' : 'rgba(0,0,0,0.32)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(top[3].x, top[3].y + sy); ctx.lineTo(top[2].x, top[2].y + sy); ctx.lineTo(top[1].x, top[1].y + sy); ctx.stroke();
  }
  poly(ctx, top, th.topElev[Math.min(2, elev)], isCracking ? '#ff5a1f' : th.mortar, isCracking ? 1.8 : 1);
  if ((col + row) % 2) poly(ctx, top, 'rgba(0,0,0,0.04)');
  ctx.save(); ctx.strokeStyle = th.topRim; ctx.globalAlpha = elev >= 1 ? 0.85 : 0.52; ctx.lineWidth = elev >= 1 ? 1.9 : 1.3;
  ctx.beginPath(); ctx.moveTo(top[3].x + 2, top[3].y); ctx.lineTo(top[0].x, top[0].y + 1); ctx.lineTo(top[1].x - 2, top[1].y); ctx.stroke();
  if (elev >= 1) {
    ctx.strokeStyle = th.lit ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(top[3].x + 2, top[3].y + 1.5); ctx.lineTo(top[2].x, top[2].y + 1.5); ctx.lineTo(top[1].x - 2, top[1].y + 1.5); ctx.stroke();
  }
  ctx.restore();
  if (inBounds(col - 1, row) && getElevation(map, col - 1, row) > elev)
    poly(ctx, [top[3], top[0], { x: c.x - hw * 0.16, y: c.y - hh * 0.18 }, { x: c.x - hw * 0.42, y: c.y + hh * 0.28 }], 'rgba(8,14,24,0.36)');
  if (inBounds(col, row - 1) && getElevation(map, col, row - 1) > elev)
    poly(ctx, [top[0], top[1], { x: c.x + hw * 0.44, y: c.y - hh * 0.04 }, { x: c.x, y: c.y - hh * 0.28 }], 'rgba(8,14,24,0.3)');
  if (isCracking) drawCrackingLedge(ctx, sk, c, t, showDropBadge);
}

function drawBlock(ctx, cx, cy, h, r, th, border) {
  const p = tileDiamond(cx, cy - h, r, r * 0.5);
  poly(ctx, [p[3], p[2], { x: p[2].x, y: p[2].y + h }, { x: p[3].x, y: p[3].y + h }], th.leftFace, border, 1.1);
  poly(ctx, [p[2], p[1], { x: p[1].x, y: p[1].y + h }, { x: p[2].x, y: p[2].y + h }], th.rightFace, border, 1.1);
  poly(ctx, p, th.topElev[2], th.topRim, 1.1);
  return p;
}

function drawProp(ctx, tr, cx, cy, th, t) {
  if (tr === 'oil') {
    ell(ctx, cx, cy + 1, 22, 10, '#141721'); ell(ctx, cx - 5, cy - 1, 10, 4, 'rgba(72,118,168,0.38)');
    ctx.strokeStyle = 'rgba(148,163,184,0.4)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx + 2, cy + 2, 15, 6.5, 0.1, 0.2, 2.3); ctx.stroke();
  } else if (tr === 'ember_grate') {
    poly(ctx, tileDiamond(cx, cy, 20, 10), '#221412', '#524744', 1.4);
    poly(ctx, tileDiamond(cx, cy, 15, 7.5), `rgba(249,115,22,${0.72 + Math.sin(t * 3.5 + cx) * 0.22})`);
    ctx.strokeStyle = '#2d292a'; ctx.lineWidth = 2;
    for (let i = -10; i <= 10; i += 6.5) { ctx.beginPath(); ctx.moveTo(cx + i - 5, cy - 4 + i * 0.3); ctx.lineTo(cx + i + 5, cy + 4 + i * 0.3); ctx.stroke(); }
  } else if (tr === 'fire') {
    poly(ctx, tileDiamond(cx, cy, 22, 11), 'rgba(180,42,12,0.45)');
    for (let i = -1; i <= 1; i++) {
      const fx = cx + i * 9, fy = cy + (i ? -2 : 2), h = 15 + Math.sin(t * 9 + i * 2 + cx) * 4;
      ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.moveTo(fx - 6, fy + 2); ctx.quadraticCurveTo(fx - 3, fy - h * 0.7, fx, fy - h); ctx.quadraticCurveTo(fx + 4, fy - h * 0.6, fx + 6, fy + 2); ctx.fill();
      ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.moveTo(fx - 3, fy + 1); ctx.quadraticCurveTo(fx, fy - h * 0.55, fx, fy - h * 0.68); ctx.quadraticCurveTo(fx + 2, fy - h * 0.4, fx + 3, fy + 1); ctx.fill();
    }
  } else if (tr === 'steam_vent') {
    ell(ctx, cx, cy + 1, 14, 7, '#475569'); ell(ctx, cx, cy, 11, 5.5, '#0f172a', '#c99a3f', 2);
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.9 + i * 0.33) % 1;
      ctx.fillStyle = `rgba(226,238,248,${(1 - ph) * 0.35})`; ctx.beginPath(); ctx.arc(cx + Math.sin(t * 2 + i) * 4, cy - 6 - ph * 22, 4 + ph * 6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (tr === 'keg') {
    ell(ctx, cx + 4, cy + 4, 12, 6, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = '#7c2d12'; ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(cx - 10, cy - 17, 20, 19, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#dc2626'; ctx.fillRect(cx - 9.5, cy - 10, 19, 5);
    ctx.strokeStyle = '#e2b755'; ctx.lineWidth = 2;
    [cy - 13, cy - 3].forEach((y) => { ctx.beginPath(); ctx.moveTo(cx - 9.5, y); ctx.lineTo(cx + 9.5, y); ctx.stroke(); });
    ell(ctx, cx, cy - 16.5, 9.5, 4.2, '#9a3412', '#e2b755', 1.6);
    ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(cx + 2, cy - 20, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (tr === 'half_cover') {
    drawBlock(ctx, cx, cy, 15, 21, th, '#201c17');
    poly(ctx, tileDiamond(cx - 4, cy - 20, 8, 4), th.topElev[2], '#201c17');
    ctx.fillStyle = '#d4a84f'; ctx.beginPath(); ctx.arc(cx, cy - 15, 2.2, 0, Math.PI * 2); ctx.fill();
  } else if (tr === 'full_cover') {
    poly(ctx, tileDiamond(cx + 9, cy + 3, 21, 10), 'rgba(0,0,0,0.34)');
    const p = drawBlock(ctx, cx, cy, 38, 20, th, '#1a1714');
    ctx.strokeStyle = '#c99a3f'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(p[3].x, p[3].y + 12); ctx.lineTo(p[2].x, p[2].y + 12); ctx.lineTo(p[1].x, p[1].y + 12); ctx.stroke();
  }
}

export function renderDiorama(ctx, session, t, hooks = {}) {
  const { map, units } = session, th = getBiomeTheme(map.biome), crk = hooks.crackingTiles ?? session.crackingTiles;
  renderBoardBackdrop(ctx, map, t);
  const uMap = new Map(), uScreens = [];
  for (const u of units) {
    if (!u.alive) continue;
    uMap.set(`${u.col},${u.row}`, u);
    uScreens.push(gridToScreen(u.col, u.row, Math.max(0, getElevation(map, u.col, u.row)), BOARD_CAMERA));
  }
  let dropBadges = 0;
  for (let s = 0; s <= (GRID_SIZE - 1) * 2; s++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const r = s - c;
      if (r < 0 || r >= GRID_SIZE) continue;
      const elev = getElevation(map, c, r), tr = getTerrain(map, c, r);
      const u = uMap.get(`${c},${r}`);
      if (elev < 0 || tr === 'chasm') drawChasm(ctx, c, r, th, BOARD_CAMERA, t);
      else {
        const isCrk = Boolean(crk?.has(`${c},${r}`));
        let showDrop = isCrk && !u && dropBadges < 2;
        if (showDrop) {
          const tp = gridToScreen(c, r, elev, BOARD_CAMERA), bx = tp.x + 14, by = tp.y + 4;
          if (uScreens.some((up) => Math.abs(up.x - bx) < 34 && by >= up.y - 68 && by <= up.y + 10)) showDrop = false;
          if (showDrop) dropBadges += 1;
        }
        drawStone(ctx, map, c, r, elev, th, BOARD_CAMERA, isCrk, t, showDrop);
        hooks.onTileSurface?.(c, r, elev);
        const pos = gridToScreen(c, r, elev, BOARD_CAMERA);
        if (tr !== 'stone') drawProp(ctx, tr, pos.x, pos.y, th, t);
      }
      if (u) hooks.onDrawUnit?.(u, elev);
    }
  }
}
