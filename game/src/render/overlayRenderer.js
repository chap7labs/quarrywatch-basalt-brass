/** Crisp non-occluding tactical tile overlays: outlines, corner chevrons, AoE rings, Overwatch, and pathing. */
import { ABILITIES } from '../data/abilities.js';
import { chebyshev, getElevation, getTerrain, gridToScreen, GRID_SIZE, hasLineOfSight, inBounds, manhattan } from '../tactics/gridMath.js';
import { reconstructPath, tileKey } from '../tactics/pathfinding.js';
import { BOARD_CAMERA, tileDiamond } from './boardRenderer.js';

function strokeDia(ctx, cx, cy, sc, st, lw = 1.8, dash = []) {
  const pts = tileDiamond(cx, cy, BOARD_CAMERA.tileW * 0.5 * sc, BOARD_CAMERA.tileH * 0.5 * sc);
  ctx.save(); ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath(); ctx.strokeStyle = st; ctx.lineWidth = lw; if (dash.length) ctx.setLineDash(dash); ctx.stroke(); ctx.restore();
}

function chevrons(ctx, cx, cy, sc, c, lw = 2) {
  const pts = tileDiamond(cx, cy, BOARD_CAMERA.tileW * 0.5 * sc, BOARD_CAMERA.tileH * 0.5 * sc);
  ctx.save(); ctx.strokeStyle = c; ctx.lineWidth = lw;
  for (let i = 0; i < 4; i++) {
    const p = pts[i], a = pts[(i + 3) % 4], b = pts[(i + 1) % 4];
    ctx.beginPath(); ctx.moveTo(p.x + (a.x - p.x) * 0.24, p.y + (a.y - p.y) * 0.24); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x + (b.x - p.x) * 0.24, p.y + (b.y - p.y) * 0.24); ctx.stroke();
  }
  ctx.restore();
}

export function buildOverlayContext(s) {
  const active = s.units.find((u) => u.id === s.activeUnitId && u.alive);
  const ab = active && s.selectedAbilityId ? ABILITIES[s.selectedAbilityId] : null;
  const attackSet = new Set(s.attackRange.map((t) => tileKey(t.col, t.row))), attackZoneSet = new Set(), overwatchSet = new Set(), aoeSet = new Set();
  if (active && active.team === 'player' && !active.hasActed && ab && (ab.range ?? 0) > 0 && s.phase === 'PLAYING') {
    const minR = ab.minRange ?? 1, maxR = ab.range ?? 1;
    for (let r = 0; r < GRID_SIZE; r++)
      for (let c = 0; c < GRID_SIZE; c++) {
        const d = manhattan(active, { col: c, row: r });
        if (d < minR || d > maxR || getTerrain(s.map, c, r) === 'chasm') continue;
        if (ab.targeting === 'tile' || ab.arcOverCover || hasLineOfSight(active, { col: c, row: r }, s.map)) attackZoneSet.add(tileKey(c, r));
      }
  }
  for (const u of s.units) {
    const ow = u.alive ? u.statuses?.overwatch : null;
    if (!ow || ow.charges <= 0) continue;
    for (let r = ow.center.row - ow.radius; r <= ow.center.row + ow.radius; r++)
      for (let c = ow.center.col - ow.radius; c <= ow.center.col + ow.radius; c++)
        if (inBounds(c, r) && chebyshev({ col: c, row: r }, ow.center) <= ow.radius) overwatchSet.add(tileKey(c, r));
  }
  const h = s.hoverTile, bc = s.shotOverlay?.blastCenter, br = s.shotOverlay?.blastRadius ?? 1;
  if (h && ab && (ab.aoeRadius ?? 0) > 0 && attackSet.has(tileKey(h.col, h.row)))
    for (let dr = -ab.aoeRadius; dr <= ab.aoeRadius; dr++)
      for (let dc = -ab.aoeRadius; dc <= ab.aoeRadius; dc++)
        if (inBounds(h.col + dc, h.row + dr)) aoeSet.add(tileKey(h.col + dc, h.row + dr));
  if (bc)
    for (let dr = -br; dr <= br; dr++)
      for (let dc = -br; dc <= br; dc++)
        if (inBounds(bc.col + dc, bc.row + dr)) aoeSet.add(tileKey(bc.col + dc, bc.row + dr));
  return { active, attackSet, attackZoneSet, overwatchSet, aoeSet };
}

export function drawTileOverlay(ctx, s, ov, col, row, elev, t) {
  const key = tileKey(col, row), p = gridToScreen(col, row, elev, BOARD_CAMERA);
  const isH = s.hoverTile && s.hoverTile.col === col && s.hoverTile.row === row;
  const isTgt = s.targetHighlight && s.targetHighlight.col === col && s.targetHighlight.row === row;
  if (s.moveRange.has(key) && !(ov.active && ov.active.col === col && ov.active.row === row)) {
    strokeDia(ctx, p.x, p.y, 0.9, 'rgba(56,189,248,0.82)', 1.7); chevrons(ctx, p.x, p.y, 0.9, '#38bdf8', 2.2);
  }
  if (ov.attackZoneSet.has(key) && !ov.attackSet.has(key)) {
    strokeDia(ctx, p.x, p.y, 0.74, 'rgba(239,68,68,0.72)', 1.5, [5, 3]);
  }
  if (ov.overwatchSet.has(key)) {
    chevrons(ctx, p.x, p.y, 0.78, `rgba(234,179,8,${0.55 + Math.sin(t * 4) * 0.2})`, 2);
    strokeDia(ctx, p.x, p.y, 0.78, 'rgba(96,165,250,0.55)', 1.2, [4, 4]);
  }
  if (ov.attackSet.has(key)) {
    const en = s.units.some((u) => u.alive && u.team === 'enemy' && u.col === col && u.row === row);
    strokeDia(ctx, p.x, p.y, 0.88, en ? '#ef4444' : '#f97316', en ? 2.6 : 1.5);
    if (en) chevrons(ctx, p.x, p.y, 0.94, '#fbbf24', 2.4);
  }
  if (ov.aoeSet.has(key)) {
    strokeDia(ctx, p.x, p.y, 0.88, '#111827', 3.2, [6, 4]);
    strokeDia(ctx, p.x, p.y, 0.88, `rgba(255,183,3,${0.8 + Math.sin(t * 5) * 0.2})`, 2, [6, 4]);
  }
  if (isTgt) {
    strokeDia(ctx, p.x, p.y, 0.98, '#ef4444', 2.8); strokeDia(ctx, p.x, p.y, 0.82, '#fbbf24', 1.8); chevrons(ctx, p.x, p.y, 1, '#fbbf24', 2.6);
  }
  if (isH) strokeDia(ctx, p.x, p.y, 0.98, '#fef08a', 2);
}

export function renderPathAndPreviewOverlays(ctx, s, t) {
  if (s.phase !== 'PLAYING' || !s.hoverTile) return;
  const active = s.units.find((u) => u.id === s.activeUnitId && u.alive);
  if (!active || active.team !== 'player') return;
  const h = s.hoverTile, key = tileKey(h.col, h.row);
  if (s.moveRange.has(key) && (h.col !== active.col || h.row !== active.row)) {
    const path = reconstructPath(s.moveRange, h.col, h.row);
    if (path.length >= 2) {
      ctx.save(); ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.6; ctx.setLineDash([7, 5]); ctx.lineDashOffset = -t * 24;
      ctx.beginPath();
      path.forEach((pt, i) => { const p = gridToScreen(pt.col, pt.row, getElevation(s.map, pt.col, pt.row), BOARD_CAMERA); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); });
      ctx.stroke(); ctx.setLineDash([]);
      const e = path[path.length - 1], ep = gridToScreen(e.col, e.row, getElevation(s.map, e.col, e.row), BOARD_CAMERA);
      ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(ep.x, ep.y, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }
  const kb = s.preview?.knockbackPreview;
  if (kb && s.preview?.defender) {
    const d = s.preview.defender, p1 = gridToScreen(d.col, d.row, getElevation(s.map, d.col, d.row), BOARD_CAMERA), p2 = gridToScreen(kb.col, kb.row, Math.max(0, getElevation(s.map, kb.col, kb.row)), BOARD_CAMERA);
    const col = kb.type === 'chasm' ? '#ef4444' : '#fbbf24';
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.setLineDash([5, 3]); ctx.beginPath(); ctx.moveTo(p1.x, p1.y - 12); ctx.lineTo(p2.x, p2.y - 10); ctx.stroke();
    ctx.setLineDash([]); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p2.x, p2.y - 10, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
}
