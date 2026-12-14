/** Multi-layer painted sculptural silhouettes, team rim lighting, active rings, and crisp unit plates. */
import { getElevation, gridToScreen } from '../tactics/gridMath.js';
import { BOARD_CAMERA } from './boardRenderer.js';

const OUT = '#10131a';
const rr = (ctx, x, y, w, h, r, f, s = OUT, lw = 1.4) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); if (f) { ctx.fillStyle = f; ctx.fill(); } if (s) { ctx.strokeStyle = s; ctx.lineWidth = lw; ctx.stroke(); } };
const circ = (ctx, x, y, r, f, s = OUT, lw = 1.4) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); if (f) { ctx.fillStyle = f; ctx.fill(); } if (s) { ctx.strokeStyle = s; ctx.lineWidth = lw; ctx.stroke(); } };
const poly = (ctx, pts, f, s = OUT, lw = 1.3) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); if (f) { ctx.fillStyle = f; ctx.fill(); } if (s) { ctx.strokeStyle = s; ctx.lineWidth = lw; ctx.stroke(); } };
const seg = (ctx, x1, y1, x2, y2, s, lw = 2.4) => { ctx.strokeStyle = s; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };

function drawBase(ctx, x, y, u, act, t) {
  ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.52)'; ctx.beginPath(); ctx.ellipse(x + 2, y + 2, 16, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.team === 'player' ? 'rgba(212,168,79,0.82)' : 'rgba(185,28,28,0.8)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.ellipse(x, y + 1, 16, 8, 0, 0, Math.PI * 2); ctx.stroke();
  if (act) {
    const p = 1 + Math.sin(t * 4.5) * 0.05, ip = u.team === 'player';
    ctx.strokeStyle = ip ? 'rgba(250,204,21,0.34)' : 'rgba(239,68,68,0.34)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(x, y + 1, 24 * p, 12 * p, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = ip ? '#eab308' : '#ef4444'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(x, y + 1, 22 * p, 11 * p, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawPlayer(ctx, x, y, u) {
  const iv = u.palette?.primary ?? '#ebe5d5', co = u.palette?.secondary ?? '#264f8f', br = u.palette?.trim ?? '#d4a84f';
  if (u.classId === 'bulwark') {
    rr(ctx, x - 9, y - 10, 7, 10, 1, '#2b3442', null); rr(ctx, x + 2, y - 10, 7, 10, 1, '#2b3442', null);
    rr(ctx, x - 13, y - 32, 26, 23, 5, co); rr(ctx, x - 9, y - 30, 18, 15, 3, iv);
    seg(ctx, x + 12, y - 16, x + 18, y - 32, br, 3); circ(ctx, x + 19, y - 34, 5, '#525b68'); circ(ctx, x, y - 36, 7.5, iv);
    ctx.fillStyle = br; ctx.beginPath(); ctx.moveTo(x - 2, y - 43); ctx.quadraticCurveTo(x + 4, y - 53, x + 9, y - 43); ctx.fill(); ctx.strokeStyle = OUT; ctx.stroke();
    poly(ctx, [[x - 18, y - 31], [x - 3, y - 33], [x - 3, y - 12], [x - 10.5, y - 4], [x - 18, y - 12]], co, br, 2.2);
    circ(ctx, x - 10.5, y - 19, 3.2, br, null);
  } else if (u.classId === 'arbalest') {
    poly(ctx, [[x - 11, y - 28], [x - 15, y - 2], [x - 5, y - 6], [x + 11, y - 3], [x + 9, y - 28]], co);
    rr(ctx, x - 8, y - 29, 16, 20, 4, iv); circ(ctx, x, y - 35, 7.5, co); ctx.fillStyle = br; ctx.fillRect(x - 4, y - 37, 9, 3.5);
    seg(ctx, x - 14, y - 22, x + 17, y - 20, '#6f4e37', 3.2);
    ctx.strokeStyle = br; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x + 12, y - 32); ctx.quadraticCurveTo(x + 22, y - 20, x + 12, y - 9); ctx.stroke();
    ctx.strokeStyle = iv; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 12, y - 32); ctx.lineTo(x - 2, y - 21); ctx.lineTo(x + 12, y - 9); ctx.stroke();
  } else if (u.classId === 'sapper') {
    rr(ctx, x - 14, y - 34, 12, 18, 4, br); ctx.fillStyle = '#38bdf8'; ctx.fillRect(x - 11, y - 30, 5, 8);
    rr(ctx, x - 9, y - 28, 19, 23, 4, co); ctx.fillStyle = iv; ctx.fillRect(x - 6, y - 26, 12, 11);
    circ(ctx, x + 1, y - 34, 7.2, '#475569'); circ(ctx, x + 4, y - 34, 2.5, '#fde047', null);
    seg(ctx, x + 3, y - 14, x + 17, y - 31, '#334155', 5); seg(ctx, x + 14, y - 34, x + 20, y - 28, br, 2.4);
  } else {
    poly(ctx, [[x - 7, y - 29], [x - 17, y - 6], [x - 5, y - 9]], co); rr(ctx, x - 8, y - 31, 16, 22, 4, iv);
    ctx.fillStyle = co; ctx.fillRect(x - 8, y - 22, 16, 7); circ(ctx, x, y - 37, 7, iv);
    poly(ctx, [[x - 4, y - 42], [x + 5, y - 51], [x + 7, y - 40]], br); seg(ctx, x - 4, y - 5, x + 15, y - 54, '#78563a', 2.6);
    poly(ctx, [[x + 13, y - 49], [x + 22, y - 57], [x + 19, y - 43], [x + 10, y - 43]], '#e2e8f0', OUT, 1.2); circ(ctx, x + 12, y - 45, 2.2, br, null);
  }
}

function drawEnemy(ctx, x, y, u) {
  const ir = u.palette?.primary ?? '#35383f', cr = u.palette?.secondary ?? '#b91c1c', sl = u.palette?.trim ?? '#64748b';
  if (u.archetypeId === 'crag_golem') {
    poly(ctx, [[x - 19, y - 22], [x - 16, y - 42], [x - 4, y - 46], [x + 7, y - 48], [x + 20, y - 36], [x + 16, y - 12], [x + 6, y - 2], [x - 8, y - 2]], '#474c57');
    poly(ctx, [[x - 15, y - 40], [x - 4, y - 45], [x + 2, y - 28], [x - 12, y - 24]], sl, null);
    ctx.strokeStyle = cr; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(x - 3, y - 32); ctx.lineTo(x + 3, y - 24); ctx.lineTo(x - 2, y - 16); ctx.stroke();
    ctx.fillStyle = '#fca5a5'; ctx.fillRect(x - 4, y - 38, 8, 2.5);
  } else if (u.archetypeId === 'cinder_lobber') {
    circ(ctx, x - 7, y - 26, 11, '#4b221a'); rr(ctx, x - 8, y - 26, 18, 21, 5, ir);
    circ(ctx, x + 14, y - 32, 6, '#f97316'); circ(ctx, x + 14, y - 33, 2.8, '#fde047', null);
    circ(ctx, x + 3, y - 32, 6.5, sl); ctx.fillStyle = cr; ctx.fillRect(x + 2, y - 33, 6, 3);
  } else if (u.archetypeId === 'skirmisher') {
    poly(ctx, [[x - 4, y - 26], [x - 18, y - 16], [x - 10, y - 11]], cr); rr(ctx, x - 9, y - 25, 18, 19, 4, ir); circ(ctx, x + 1, y - 30, 6.5, sl);
    [[-10, -21, -16], [9, 22, 18]].forEach(([bx, cx1, tx]) => {
      ctx.fillStyle = '#cbd5e1'; ctx.strokeStyle = OUT; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x + bx, y - 15); ctx.quadraticCurveTo(x + cx1, y - 22, x + tx, y - 31); ctx.lineTo(x + bx, y - 19); ctx.closePath(); ctx.fill(); ctx.stroke();
    });
  } else if (u.archetypeId === 'shield_warden') {
    rr(ctx, x - 10, y - 31, 20, 26, 4, ir); circ(ctx, x, y - 36, 7, sl); seg(ctx, x + 12, y - 4, x + 12, y - 50, '#64748b', 2.4);
    poly(ctx, [[x + 12, y - 55], [x + 16, y - 46], [x + 8, y - 46]], '#e2e8f0', null); rr(ctx, x - 17, y - 32, 16, 26, 2, '#252932', sl, 2);
    ctx.strokeStyle = cr; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(x - 14, y - 23); ctx.lineTo(x - 9, y - 15); ctx.lineTo(x - 4, y - 23); ctx.stroke();
  } else if (u.archetypeId === 'rift_stalker') {
    rr(ctx, x - 9, y - 28, 18, 22, 4, ir);
    poly(ctx, [[x - 8, y - 34], [x - 14, y - 45], [x - 2, y - 39], [x + 2, y - 39], [x + 14, y - 45], [x + 8, y - 34]], cr);
    circ(ctx, x, y - 33, 6.5, '#1e222a'); seg(ctx, x - 14, y - 6, x + 15, y - 45, '#cbd5e1', 2); seg(ctx, x + 14, y - 6, x - 15, y - 45, '#cbd5e1', 2);
  } else {
    seg(ctx, x - 11, y - 18, x - 15, y - 60, '#525b68', 2.5); poly(ctx, [[x - 15, y - 59], [x - 29, y - 53], [x - 26, y - 38], [x - 15, y - 42]], cr);
    rr(ctx, x - 13, y - 35, 26, 29, 5, ir); poly(ctx, [[x - 18, y - 33], [x - 13, y - 42], [x - 5, y - 33]], sl, null);
    poly(ctx, [[x + 5, y - 33], [x + 13, y - 42], [x + 18, y - 33]], sl, null); circ(ctx, x, y - 41, 8, cr); ctx.fillStyle = '#475569'; ctx.fillRect(x + 10, y - 36, 9, 26);
  }
}

export function drawUnit(ctx, u, elev, act, t) {
  const pos = gridToScreen(u.col, u.row, Math.max(0, elev), BOARD_CAMERA);
  drawBase(ctx, pos.x, pos.y, u, act, t);
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (u.team === 'player') drawPlayer(ctx, pos.x, pos.y, u); else drawEnemy(ctx, pos.x, pos.y, u);
  ctx.restore();
}

export function drawUnitPlates(ctx, s, pv) {
  for (const u of s.units) {
    if (!u.alive) continue;
    const pos = gridToScreen(u.col, u.row, Math.max(0, getElevation(s.map, u.col, u.row)), BOARD_CAMERA);
    const boss = u.archetypeId === 'siege_captain', tgt = pv?.defender?.id === u.id, w = boss ? 48 : 38, px = Math.round(pos.x - w * 0.5), py = Math.round(pos.y - (boss ? 64 : 55));
    ctx.save();
    rr(ctx, px - 2, py - 2, w + 4, 10, 3, 'rgba(11,14,20,0.92)', tgt ? '#fbbf24' : u.id === s.activeUnitId ? '#eab308' : '#3b4252', tgt || u.id === s.activeUnitId ? 1.8 : 1);
    const pct = Math.max(0, Math.min(1, u.hp / u.maxHp));
    ctx.fillStyle = '#1f2430'; ctx.fillRect(px, py, w, 6);
    ctx.fillStyle = u.team === 'player' ? '#38bdf8' : '#ef4444'; ctx.fillRect(px, py, Math.round(w * pct), 6);
    if (tgt && pv.totalEstimated > 0) {
      const rp = Math.max(0, (u.hp - pv.totalEstimated) / u.maxHp);
      ctx.fillStyle = '#fde047'; ctx.fillRect(px + Math.round(w * rp), py, Math.round(w * (pct - rp)), 6);
    }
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
