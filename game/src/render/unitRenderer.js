/** Multi-layer 1.2x painted sculptural silhouettes, team rim lighting, active rings, and diegetic unit badges. */
import { getElevation, getTerrain, gridToScreen } from '../tactics/gridMath.js';
import { BOARD_CAMERA } from './boardRenderer.js';

const OUT = '#111827', LW = 1.85;
const rr = (ctx, x, y, w, h, r, f, s = OUT, lw = LW) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); if (f) { ctx.fillStyle = f; ctx.fill(); } if (s) { ctx.strokeStyle = s; ctx.lineWidth = lw; ctx.stroke(); } };
const circ = (ctx, x, y, r, f, s = OUT, lw = LW) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); if (f) { ctx.fillStyle = f; ctx.fill(); } if (s) { ctx.strokeStyle = s; ctx.lineWidth = lw; ctx.stroke(); } };
const poly = (ctx, pts, f, s = OUT, lw = LW) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); if (f) { ctx.fillStyle = f; ctx.fill(); } if (s) { ctx.strokeStyle = s; ctx.lineWidth = lw; ctx.stroke(); } };
const seg = (ctx, x1, y1, x2, y2, s, lw = 2.4) => { ctx.strokeStyle = s; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };

function drawBase(ctx, x, y, u, act, t) {
  ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.52)'; ctx.beginPath(); ctx.ellipse(x + 2, y + 2, 18, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.team === 'player' ? 'rgba(212,168,79,0.88)' : 'rgba(220,38,38,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x, y + 1, 18, 9, 0, 0, Math.PI * 2); ctx.stroke();
  if (act) {
    const p = 1 + Math.sin(t * 4.5) * 0.05, ip = u.team === 'player';
    ctx.strokeStyle = ip ? 'rgba(250,204,21,0.36)' : 'rgba(239,68,68,0.36)'; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.ellipse(x, y + 1, 26 * p, 13 * p, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = ip ? '#eab308' : '#ef4444'; ctx.lineWidth = 2.3;
    ctx.beginPath(); ctx.ellipse(x, y + 1, 24 * p, 12 * p, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawPlayer(ctx, u) {
  const iv = u.palette?.primary ?? '#ebe5d5', co = u.palette?.secondary ?? '#264f8f', br = u.palette?.trim ?? '#d4a84f';
  if (u.classId === 'rammer') {
    rr(ctx, -9, -10, 7, 10, 1, '#26303d', OUT, 1.4); rr(ctx, 2, -10, 7, 10, 1, '#26303d', OUT, 1.4);
    rr(ctx, -13, -32, 26, 23, 5, co); rr(ctx, -9, -30, 18, 15, 3, iv, null);
    seg(ctx, 11, -16, 20, -35, OUT, 5); seg(ctx, 11, -16, 20, -35, br, 3); circ(ctx, 20, -37, 5.6, '#475569');
    circ(ctx, 0, -37, 7.5, iv);
    poly(ctx, [[-11, -40], [-7, -48], [-3, -41]], br); poly(ctx, [[11, -40], [7, -48], [3, -41]], br);
    poly(ctx, [[-23, -34], [-3, -36], [-3, -10], [-13, -1], [-23, -10]], '#3b4252', OUT, 2.5);
    poly(ctx, [[-21, -32], [-5, -34], [-5, -11], [-13, -3.5], [-21, -11]], null, br, 1.5);
    seg(ctx, -20, -23, -6, -23, br, 1.9); circ(ctx, -13, -17, 3.8, br);
  } else if (u.classId === 'bolter') {
    poly(ctx, [[-11, -28], [-15, -2], [-5, -6], [11, -3], [9, -28]], co);
    rr(ctx, -8, -29, 16, 20, 4, iv); circ(ctx, 0, -36, 7.8, co);
    poly(ctx, [[-7, -40], [0, -45], [7, -40], [5, -33], [-5, -33]], '#1e3a6d');
    ctx.fillStyle = br; ctx.fillRect(-4, -37, 9, 3.5);
    seg(ctx, -15, -22, 21, -20, OUT, 5.2); seg(ctx, -15, -22, 21, -20, '#6f4e37', 3.2);
    ctx.strokeStyle = OUT; ctx.lineWidth = 4.6; ctx.beginPath(); ctx.moveTo(12, -38); ctx.quadraticCurveTo(27, -21, 12, -4); ctx.stroke();
    ctx.strokeStyle = br; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.strokeStyle = iv; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(12, -37); ctx.lineTo(-3, -21); ctx.lineTo(12, -5); ctx.stroke();
  } else if (u.classId === 'kilner') {
    rr(ctx, -17, -42, 14, 25, 4, '#c2410c'); rr(ctx, -14, -46, 8, 5, 2, '#ea580c', OUT, 1.6);
    rr(ctx, -14, -36, 7, 11, 2, '#fbbf24', OUT, 1.3);
    rr(ctx, -8, -28, 18, 23, 4, co); ctx.fillStyle = iv; ctx.fillRect(-5, -26, 12, 11);
    circ(ctx, 1, -35, 7.5, '#475569'); circ(ctx, 4, -35, 2.8, '#fde047', OUT, 1.1);
    circ(ctx, -10, -10, 4.8, '#0f172a', '#38bdf8', 1.4);
    seg(ctx, 4, -14, 18, -34, OUT, 7); seg(ctx, 4, -14, 18, -34, '#334155', 4.6); seg(ctx, 14, -37, 21, -30, '#ea580c', 2.6);
  } else {
    poly(ctx, [[-7, -29], [-17, -6], [-5, -9]], co); rr(ctx, -8, -31, 16, 22, 4, iv);
    ctx.fillStyle = co; ctx.fillRect(-8, -22, 16, 7); circ(ctx, 0, -37, 7.2, iv);
    poly(ctx, [[-4, -42], [5, -51], [7, -40]], br);
    circ(ctx, -10, -21, 5.2, br); circ(ctx, -10, -21, 2, '#1e293b', null);
    seg(ctx, -4, -5, 18, -62, OUT, 4.6); seg(ctx, -4, -5, 18, -62, '#78563a', 2.6);
    poly(ctx, [[15, -55], [27, -64], [22, -47], [12, -48]], '#e2e8f0', OUT, 1.8);
    seg(ctx, 7, -23, 25, -38, OUT, 4.6); seg(ctx, 7, -23, 25, -38, br, 2.6);
    poly(ctx, [[22, -42], [29, -42], [27, -33], [22, -37]], br, OUT, 1.6);
  }
}

function drawEnemy(ctx, u) {
  const ir = u.palette?.primary ?? '#35383f', cr = u.palette?.secondary ?? '#b91c1c', sl = u.palette?.trim ?? '#64748b';
  if (u.archetypeId === 'crag_golem') {
    poly(ctx, [[-19, -22], [-16, -42], [-4, -46], [7, -48], [20, -36], [16, -12], [6, -2], [-8, -2]], '#474c57');
    poly(ctx, [[-15, -40], [-4, -45], [2, -28], [-12, -24]], sl, null);
    ctx.strokeStyle = cr; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-3, -32); ctx.lineTo(3, -24); ctx.lineTo(-2, -16); ctx.stroke();
    ctx.fillStyle = '#fca5a5'; ctx.fillRect(-4, -38, 8, 2.5);
  } else if (u.archetypeId === 'cinder_lobber') {
    circ(ctx, -7, -26, 11, '#4b221a'); rr(ctx, -8, -26, 18, 21, 5, ir);
    circ(ctx, 14, -32, 6, '#f97316'); circ(ctx, 14, -33, 2.8, '#fde047', null);
    circ(ctx, 3, -32, 6.5, sl); ctx.fillStyle = cr; ctx.fillRect(2, -33, 6, 3);
  } else if (u.archetypeId === 'skirmisher') {
    poly(ctx, [[-4, -26], [-18, -16], [-10, -11]], cr); rr(ctx, -9, -25, 18, 19, 4, ir); circ(ctx, 1, -30, 6.5, sl);
    [[-10, -21, -16], [9, 22, 18]].forEach(([bx, cx1, tx]) => {
      ctx.fillStyle = '#cbd5e1'; ctx.strokeStyle = OUT; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(bx, -15); ctx.quadraticCurveTo(cx1, -22, tx, -31); ctx.lineTo(bx, -19); ctx.closePath(); ctx.fill(); ctx.stroke();
    });
  } else if (u.archetypeId === 'shield_warden') {
    rr(ctx, -10, -31, 20, 26, 4, ir); circ(ctx, 0, -36, 7, sl); seg(ctx, 12, -4, 12, -50, '#64748b', 2.4);
    poly(ctx, [[12, -55], [16, -46], [8, -46]], '#e2e8f0', OUT, 1.2); rr(ctx, -17, -32, 16, 26, 2, '#252932', sl, 2);
    ctx.strokeStyle = cr; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-14, -23); ctx.lineTo(-9, -15); ctx.lineTo(-4, -23); ctx.stroke();
  } else if (u.archetypeId === 'rift_stalker') {
    rr(ctx, -9, -28, 18, 22, 4, ir);
    poly(ctx, [[-8, -34], [-14, -45], [-2, -39], [2, -39], [14, -45], [8, -34]], cr);
    circ(ctx, 0, -33, 6.5, '#1e222a'); seg(ctx, -14, -6, 15, -45, '#cbd5e1', 2); seg(ctx, 14, -6, -15, -45, '#cbd5e1', 2);
  } else {
    seg(ctx, -11, -18, -15, -60, '#525b68', 2.5); poly(ctx, [[-15, -59], [-29, -53], [-26, -38], [-15, -42]], cr);
    rr(ctx, -13, -35, 26, 29, 5, ir); poly(ctx, [[-18, -33], [-13, -42], [-5, -33]], sl, null);
    poly(ctx, [[5, -33], [13, -42], [18, -33]], sl, null); circ(ctx, 0, -41, 8, cr); ctx.fillStyle = '#475569'; ctx.fillRect(10, -36, 9, 26);
  }
}

export function drawUnit(ctx, u, elev, act, t) {
  const pos = gridToScreen(u.col, u.row, Math.max(0, elev), BOARD_CAMERA);
  drawBase(ctx, pos.x, pos.y, u, act, t);
  ctx.save(); ctx.translate(pos.x, pos.y); ctx.scale(1.2, 1.2); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (u.team === 'player') drawPlayer(ctx, u); else drawEnemy(ctx, u);
  ctx.restore();
}

function drawDiegeticBadge(ctx, kind, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  if (scale !== 1) ctx.scale(scale, scale);
  if (kind === 'shield') {
    poly(ctx, [[-7, -7], [7, -7], [7, 1], [0, 8], [-7, 1]], '#cbd5e1', OUT, 1.6);
    seg(ctx, 0, -5, 0, 5, '#475569', 1.6); seg(ctx, -4, -2, 4, -2, '#475569', 1.6);
  } else if (kind === 'flame') {
    ctx.fillStyle = '#ff5a1f'; ctx.strokeStyle = OUT; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.quadraticCurveTo(8, 0, 5, 7); ctx.quadraticCurveTo(0, 10, -5, 7); ctx.quadraticCurveTo(-8, 0, 0, -9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(0, 3, 2.7, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'drop') {
    rr(ctx, -14, -7, 28, 13, 3, '#111827', '#fbbf24', 1.4);
    ctx.fillStyle = '#fef08a'; ctx.font = '800 8px "Segoe UI",system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('DROP', 0, 0);
  } else if (kind === 'pinned') {
    circ(ctx, -3, 0, 4, null, '#e2e8f0', 2); circ(ctx, 3, 0, 4, null, '#94a3b8', 2);
    seg(ctx, -5, -5, 5, 5, '#ef4444', 1.8);
  }
  ctx.restore();
}

export function drawUnitPlates(ctx, s, pv) {
  const unitPos = new Map();
  for (const u of s.units) {
    if (!u.alive) continue;
    unitPos.set(u.id, gridToScreen(u.col, u.row, Math.max(0, getElevation(s.map, u.col, u.row)), BOARD_CAMERA));
  }
  for (const u of s.units) {
    if (!u.alive) continue;
    const tr = getTerrain(s.map, u.col, u.row), pos = unitPos.get(u.id);
    const elev = Math.max(0, getElevation(s.map, u.col, u.row));
    const boss = u.archetypeId === 'siege_captain', tgt = pv?.defender?.id === u.id, w = boss ? 48 : 38, px = Math.round(pos.x - w * 0.5), py = Math.round(pos.y - (boss ? 76 : 64));
    ctx.save();
    rr(ctx, px - 2, py - 2, w + 4, 10, 3, 'rgba(11,14,20,0.92)', tgt ? '#fbbf24' : u.id === s.activeUnitId ? '#eab308' : '#3b4252', tgt || u.id === s.activeUnitId ? 1.8 : 1);
    const pct = Math.max(0, Math.min(1, u.hp / u.maxHp));
    ctx.fillStyle = '#1f2430'; ctx.fillRect(px, py, w, 6);
    ctx.fillStyle = u.team === 'player' ? '#38bdf8' : '#ef4444'; ctx.fillRect(px, py, Math.round(w * pct), 6);
    if (tgt && pv.totalEstimated > 0) {
      const rp = Math.max(0, (u.hp - pv.totalEstimated) / u.maxHp);
      ctx.fillStyle = '#fde047'; ctx.fillRect(px + Math.round(w * rp), py, Math.round(w * (pct - rp)), 6);
    }
    const icons = [];
    const defArc = s.shotOverlay?.deflectArc, isDefTgt = Boolean(defArc && u.col === defArc.toCol && u.row === defArc.toRow);
    if ((u.statuses?.braceArmor ?? 0) > 0 || (tgt && pv?.coverType !== 'none') || isDefTgt) icons.push('shield');
    if ((u.statuses?.burning ?? 0) > 0 || tr === 'oil' || tr === 'fire' || tr === 'ember_grate') icons.push('flame');
    if (elev >= 1 && (u.range >= 2 || (pv?.isHighGround && u.id === s.activeUnitId))) icons.push('drop');
    if ((u.statuses?.pinned ?? 0) > 0) icons.push('pinned');
    const hits = (bx) => [...unitPos.entries()].some(([id, op]) => id !== u.id && Math.abs(op.x - bx) < 32 && pos.y - 38 >= op.y - 54 && pos.y - 38 <= op.y + 18);
    const side = hits(pos.x + 28) && !hits(pos.x - 28) ? -1 : 1;
    icons.slice(0, 3).forEach((ic, idx) => {
      const sc = isDefTgt && ic === 'shield' ? 1.35 : 1;
      drawDiegeticBadge(ctx, ic, pos.x + side * (sc > 1 ? 32 : 28), pos.y - 38 + idx * 17, sc);
    });
    const tags = [];
    if (u.statuses?.exposed > 0) tags.push(['EXPOSED', '#7c2d12', '#fdba74']);
    if (u.statuses?.overwatch?.charges > 0) tags.push(['OVERWATCH', '#1e3a8a', '#93c5fd']);
    if ((u.statuses?.braceArmor ?? 0) > 0) tags.push(['BRACED', '#1e293b', '#fde047']);
    if ((u.statuses?.burning ?? 0) > 0) tags.push(['BURN', '#991b1b', '#fef08a']);
    if (tags.length) {
      ctx.font = 'bold 9px "Segoe UI",system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      tags.slice(0, 2).forEach(([l, bg, fg], i) => {
        const ty = py - 10 - i * 14, tw = ctx.measureText(l).width + 8;
        ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(pos.x - tw * 0.5, ty - 6, tw, 12, 3); ctx.fill();
        ctx.fillStyle = fg; ctx.fillText(l, pos.x, ty + 0.5);
      });
    }
    ctx.restore();
  }
}
