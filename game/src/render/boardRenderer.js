/** Isometric 3D terraced quarry diorama renderer with 8 biome palettes and terrain props. */
import { getElevation, getTerrain, gridToScreen, GRID_SIZE, inBounds } from '../tactics/gridMath.js';

export const BOARD_CAMERA = { tileW: 76, tileH: 38, elevStep: 18, zoom: 1, originX: 670, originY: 196 };

const B = (l, st, sb, sg, hz, te, tr, lf, rf, mt, ct, cg, cty) =>
  ({ label: l, skyTop: st, skyBot: sb, sunGlow: sg, horizon: hz, topElev: te, topRim: tr, leftFace: lf, rightFace: rf, mortar: mt, chasmTop: ct, chasmGlow: cg, chasmType: cty });

export const BIOME_THEMES = {
  limestone: B('LIMESTONE QUARRY', '#242019', '#13161b', 'rgba(255,212,138,.16)', '#3c3426', ['#c9ba98', '#dacba9', '#ebe0c4'], '#f4ecd6', '#9e8c6b', '#7a6a4f', 'rgba(65,52,34,.32)', '#161412', 'rgba(212,150,64,.18)', 'void'),
  foundry: B('SMELTING FOUNDRY', '#2a1816', '#120e11', 'rgba(255,118,48,.2)', '#3f231e', ['#4f4749', '#625657', '#786765'], '#99827a', '#3d3538', '#2b2427', 'rgba(20,12,12,.45)', '#2c0d07', 'rgba(255,98,28,.55)', 'magma'),
  canal: B('FLOODED SLUICES', '#17282e', '#0f171c', 'rgba(130,214,218,.16)', '#243c44', ['#7c9697', '#8fa9a8', '#a7c0bd'], '#cde0dc', '#587173', '#405558', 'rgba(26,46,50,.34)', '#123a46', 'rgba(56,189,248,.38)', 'water'),
  ridge: B('HIGHLAND RIDGE', '#2c241b', '#14171d', 'rgba(245,184,102,.17)', '#4a3a2a', ['#b89d79', '#c8af8c', '#dac3a0'], '#edd9ba', '#8c7253', '#6b553c', 'rgba(56,42,26,.34)', '#16171d', 'rgba(148,163,184,.18)', 'void'),
  basalt: B('BASALT SPAN', '#1b202b', '#0e1015', 'rgba(239,108,60,.16)', '#2d3342', ['#4e5666', '#606a7d', '#758196'], '#99a6bd', '#3a414f', '#292e39', 'rgba(15,19,26,.48)', '#260e0a', 'rgba(234,88,12,.45)', 'magma'),
  cistern: B('SALT BASIN', '#1d292d', '#10161a', 'rgba(216,242,244,.16)', '#314247', ['#b8c6c9', '#cbd8da', '#dee9eb'], '#f3f9fa', '#839599', '#627377', 'rgba(42,60,66,.28)', '#14323b', 'rgba(103,232,249,.28)', 'water'),
  viaduct: B('IRON VIADUCT', '#1d2129', '#0e1116', 'rgba(212,168,79,.15)', '#2d333e', ['#616773', '#747b89', '#8a92a1'], '#aeb6c4', '#484d58', '#343841', 'rgba(18,22,28,.46)', '#12151c', 'rgba(100,116,139,.2)', 'void'),
  keep: B('CITADEL KEEP', '#221c2a', '#0e0f15', 'rgba(234,179,8,.18)', '#352f42', ['#545061', '#686377', '#7f7891'], '#b39c64', '#3e3a48', '#2b2833', 'rgba(18,16,24,.46)', '#130e18', 'rgba(217,119,6,.34)', 'magma'),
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
  sky.addColorStop(0, th.skyTop); sky.addColorStop(0.6, th.skyBot); sky.addColorStop(1, '#090b0f');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 1280, 720);
  const sun = ctx.createRadialGradient(260, 140, 20, 420, 220, 640);
  sun.addColorStop(0, th.sunGlow); sun.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, 1280, 720);
  ctx.save(); ctx.fillStyle = th.horizon; ctx.globalAlpha = 0.28; ctx.beginPath();
  [[0, 260], [140, 210], [240, 225], [350, 150], [480, 165], [880, 155], [1030, 195], [1160, 170], [1280, 220], [1280, 720], [0, 720]]
    .forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.fillStyle = 'rgba(255,228,180,0.16)';
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.arc(((i * 197 + t * (6 + (i % 4) * 2)) % 1260) + 10, 95 + ((i * 89 + Math.sin(t * 0.7 + i) * 14) % 520), 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawChasm(ctx, col, row, th, cam, t) {
  const hw = cam.tileW * 0.5, hh = cam.tileH * 0.5, c = gridToScreen(col, row, 0, cam), pts = tileDiamond(c.x, c.y + 11.7, hw, hh);
  poly(ctx, pts, th.chasmTop, 'rgba(0,0,0,0.55)');
  if (th.chasmType === 'void') return poly(ctx, pts, th.chasmGlow);
  const p = Math.sin(t * 2.3 + col * 0.9 + row) * 0.5 + 0.5, w = th.chasmType === 'water';
  poly(ctx, pts, w ? `rgba(34,158,188,${0.22 + p * 0.14})` : `rgba(234,88,12,${0.2 + p * 0.22})`);
  ctx.strokeStyle = w ? `rgba(186,240,255,${0.28 + p * 0.2})` : `rgba(253,186,116,${0.42 + p * 0.25})`;
  ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(c.x - hw * 0.4, c.y + 11); ctx.lineTo(c.x + hw * 0.3, c.y + (w ? 8.5 : 13)); ctx.stroke();
}

function drawStone(ctx, map, col, row, elev, th, cam) {
  const hw = cam.tileW * 0.5, hh = cam.tileH * 0.5, sk = 24 + elev * cam.elevStep, c = gridToScreen(col, row, elev, cam), top = tileDiamond(c.x, c.y, hw, hh);
  poly(ctx, [top[3], top[2], { x: top[2].x, y: top[2].y + sk }, { x: top[3].x, y: top[3].y + sk }], th.leftFace, th.mortar);
  poly(ctx, [top[2], top[1], { x: top[1].x, y: top[1].y + sk }, { x: top[2].x, y: top[2].y + sk }], th.rightFace, th.mortar);
  for (let s = 1; s <= elev; s++) {
    const sy = s * cam.elevStep;
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(top[3].x, top[3].y + sy); ctx.lineTo(top[2].x, top[2].y + sy); ctx.lineTo(top[1].x, top[1].y + sy); ctx.stroke();
  }
  poly(ctx, top, th.topElev[Math.min(2, elev)], th.mortar);
  if ((col + row) % 2) poly(ctx, top, 'rgba(0,0,0,0.05)');
  ctx.save(); ctx.strokeStyle = th.topRim; ctx.globalAlpha = 0.45; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(top[3].x + 2, top[3].y); ctx.lineTo(top[0].x, top[0].y + 1); ctx.lineTo(top[1].x - 2, top[1].y); ctx.stroke(); ctx.restore();
  if (inBounds(col - 1, row) && getElevation(map, col - 1, row) > elev)
    poly(ctx, [top[3], top[0], { x: c.x - hw * 0.25, y: c.y - hh * 0.25 }, { x: c.x - hw * 0.5, y: c.y + hh * 0.2 }], 'rgba(6,8,12,0.28)');
  if (inBounds(col, row - 1) && getElevation(map, col, row - 1) > elev)
    poly(ctx, [top[0], top[1], { x: c.x + hw * 0.5, y: c.y - hh * 0.1 }, { x: c.x, y: c.y - hh * 0.35 }], 'rgba(6,8,12,0.24)');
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
  const { map, units } = session, th = getBiomeTheme(map.biome);
  renderBoardBackdrop(ctx, map, t);
  const uMap = new Map();
  for (const u of units) if (u.alive) uMap.set(`${u.col},${u.row}`, u);
  for (let s = 0; s <= (GRID_SIZE - 1) * 2; s++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const r = s - c;
      if (r < 0 || r >= GRID_SIZE) continue;
      const elev = getElevation(map, c, r), tr = getTerrain(map, c, r);
      if (elev < 0 || tr === 'chasm') drawChasm(ctx, c, r, th, BOARD_CAMERA, t);
      else {
        drawStone(ctx, map, c, r, elev, th, BOARD_CAMERA);
        hooks.onTileSurface?.(c, r, elev);
        const pos = gridToScreen(c, r, elev, BOARD_CAMERA);
        if (tr !== 'stone') drawProp(ctx, tr, pos.x, pos.y, th, t);
      }
      const u = uMap.get(`${c},${r}`);
      if (u) hooks.onDrawUnit?.(u, elev);
    }
  }
}
