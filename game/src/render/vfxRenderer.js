/** Live & showcase VFX renderer plus high-contrast Hero Combat Callout Banner. */
import { getElevation, gridToScreen } from '../tactics/gridMath.js';
import { BOARD_CAMERA } from './boardRenderer.js';

const TONE = { fire: '#fb923c', brass: '#fde047', crimson: '#f87171', cobalt: '#60a5fa', amber: '#fbbf24', slate: '#e2e8f0' };
const FNT = '"Segoe UI",system-ui,sans-serif';
const tc = (m, c, r, dy = -16) => { const p = gridToScreen(c, r, Math.max(0, getElevation(m, c, r)), BOARD_CAMERA); return { x: p.x, y: p.y + dy }; };
const arc = (ctx, a, b, h, c, lw = 2.6, d = 0) => { ctx.save(); ctx.strokeStyle = c; ctx.lineWidth = lw; if (d) ctx.setLineDash([7, 4]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) * 0.5, Math.min(a.y, b.y) - h, b.x, b.y); ctx.stroke(); ctx.restore(); };

function burst(ctx, x, y, ro, ri, n, f, s) {
  ctx.save(); ctx.beginPath();
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro, a = (i * Math.PI) / n, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
  ctx.closePath(); if (f) { ctx.fillStyle = f; ctx.fill(); } if (s) { ctx.strokeStyle = s; ctx.lineWidth = 1.6; ctx.stroke(); }
  ctx.restore();
}

export const createVfxState = () => ({ items: [] });
export function absorbSessionVfx(vs, s, pin = false) {
  while (s.vfxEvents?.length) { const e = s.vfxEvents.shift(); vs.items.push({ ...e, age: 0, ttl: e.type === 'floating_text' ? 1.55 : 1.05, pinned: pin }); }
}
export function stepVfxState(vs, dt) {
  for (let i = vs.items.length - 1; i >= 0; i--) if (!vs.items[i].pinned && (vs.items[i].age += dt) >= vs.items[i].ttl) vs.items.splice(i, 1);
}

function drawArrow(ctx, pts, col, hi, label) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const trace = () => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); };
  trace(); ctx.strokeStyle = '#111827'; ctx.lineWidth = 7.5; ctx.stroke();
  trace(); ctx.strokeStyle = col; ctx.lineWidth = 4.6; ctx.stroke();
  trace(); ctx.strokeStyle = hi; ctx.lineWidth = 1.6; ctx.setLineDash([7, 5]); ctx.stroke(); ctx.setLineDash([]);
  const a = pts[pts.length - 2], b = pts[pts.length - 1], ang = Math.atan2(b.y - a.y, b.x - a.x);
  ctx.translate(b.x, b.y); ctx.rotate(ang);
  ctx.fillStyle = col; ctx.strokeStyle = '#111827'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-10, -8); ctx.lineTo(-6, 0); ctx.lineTo(-10, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  if (label) {
    const m = pts[1] ?? pts[0];
    ctx.save(); ctx.fillStyle = '#111827'; ctx.strokeStyle = hi; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(m.x - 19, m.y - 24, 38, 15, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fef08a'; ctx.font = `800 10px ${FNT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, m.x, m.y - 16); ctx.restore();
  }
}

function drawDeflect(ctx, map, ev) {
  const p1 = tc(map, ev.fromCol, ev.fromRow, -24), pc = tc(map, ev.coverCol, ev.coverRow, -22), pd = { x: pc.x + 28, y: pc.y - 42 };
  arc(ctx, p1, pc, 22, '#111827', 5); arc(ctx, p1, pc, 22, '#f8fafc', 2.8);
  ctx.save(); ctx.strokeStyle = '#111827'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(pc.x, pc.y); ctx.lineTo(pd.x, pd.y); ctx.stroke();
  ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2.8; ctx.stroke();
  ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(pd.x - 11, pd.y + 15); ctx.lineTo(pd.x, pd.y); ctx.stroke();
  burst(ctx, pc.x, pc.y, 22, 7, 7, '#fde047', '#ef4444');
  ctx.restore();
}

function renderShotOverlay(ctx, s, tSec) {
  const ov = s.shotOverlay;
  if (!ov) return;
  const { map } = s;
  if (ov.blastCenter) {
    const c = tc(map, ov.blastCenter.col, ov.blastCenter.row, -4), rx = BOARD_CAMERA.tileW * 1.42, ry = BOARD_CAMERA.tileH * 1.42;
    ctx.save(); ctx.setLineDash([8, 5]); ctx.lineDashOffset = -tSec * 18;
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 4.6; ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 2.4; ctx.stroke(); ctx.restore();
  }
  if (ov.chainArc) {
    const a = tc(map, ov.chainArc.fromCol, ov.chainArc.fromRow, -26), b = tc(map, ov.chainArc.toCol, ov.chainArc.toRow, -24);
    arc(ctx, a, b, 34, '#111827', 5.8); arc(ctx, a, b, 34, '#b45309', 3.4); arc(ctx, a, b, 34, '#fde047', 2, 1);
    ctx.save(); ctx.strokeStyle = '#fde047'; ctx.fillStyle = '#111827'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(b.x, b.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  if (ov.shoveArrow) {
    const sh = ov.shoveArrow, p1 = tc(map, sh.fromCol, sh.fromRow, -18), pv = tc(map, sh.viaCol, sh.viaRow, -18);
    const te = getElevation(map, sh.toCol, sh.toRow), p2 = te < 0 ? gridToScreen(sh.toCol, sh.toRow, 0, BOARD_CAMERA) : tc(map, sh.toCol, sh.toRow, -12);
    if (te < 0) p2.y += 10;
    drawArrow(ctx, [p1, pv, p2], '#ef4444', '#fef08a', ov.diegeticIcons?.includes('ram') ? 'RAM' : '');
  }
  if (ov.deflectArc) drawDeflect(ctx, map, ov.deflectArc);
}

function renderEnemyIntents(ctx, s, tSec) {
  const intents = s.enemyIntents;
  if (s.phase !== 'PLAYING' || !intents?.length) return;
  const { map, units } = s;
  const uPos = units.filter((u) => u.alive).map((u) => tc(map, u.col, u.row, -20));
  const pTgt = s.targetHighlight ?? s.hoverTile;
  const pPos = pTgt ? tc(map, pTgt.col, pTgt.row, -54) : null;
  const placed = [];

  for (const it of intents) {
    if (!units.some((u) => u.id === it.unitId && u.alive)) continue;
    const p1 = tc(map, it.fromCol, it.fromRow, -20), p2 = tc(map, it.targetCol, it.targetRow, -18);
    const dx = p2.x - p1.x, dy = p2.y - p1.y, len = Math.hypot(dx, dy);
    if (len > 12) {
      const ex = p2.x - (dx / len) * 16, ey = p2.y - (dy / len) * 16;
      ctx.save(); ctx.lineCap = 'round'; ctx.setLineDash([6, 4]); ctx.lineDashOffset = -tSec * 14;
      for (const [col, lw] of [['#111827', 4.6], ['#ef4444', 2.4]]) {
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(ex, ey); ctx.stroke();
      }
      ctx.setLineDash([]); ctx.translate(ex, ey); ctx.rotate(Math.atan2(dy, dx));
      ctx.fillStyle = '#ef4444'; ctx.strokeStyle = '#111827'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-7, -5.5); ctx.lineTo(-4, 0); ctx.lineTo(-7, 5.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    const label = it.label || 'INTENT: SLAM';
    ctx.save(); ctx.font = `800 9.5px ${FNT}`;
    const bw = Math.round(ctx.measureText(label).width + 16), bh = 17;
    let best = { x: p1.x + 54, y: p1.y - 42, pen: 1e9 };
    for (const [ox, oy] of [[54, -42], [-54, -42], [58, -12], [-58, -12], [0, -78]]) {
      const cx = p1.x + ox, cy = p1.y + oy;
      let pen = (cx - bw * 0.5 < 218 || cx + bw * 0.5 > 1266 || cy - 9 < 58 || cy + 9 > 616) ? 100 : 0;
      for (const up of uPos) if (Math.abs(cx - up.x) < bw * 0.5 + 16 && Math.abs(cy - (up.y - 12)) < 24) pen += 40;
      if (pPos && Math.abs(cx - pPos.x) < bw * 0.5 + 78 && Math.abs(cy - pPos.y) < 26) pen += 80;
      for (const pl of placed) if (Math.abs(cx - pl.x) < (bw + pl.w) * 0.5 + 6 && Math.abs(cy - pl.y) < 20) pen += 50;
      if (pen < best.pen) best = { x: cx, y: cy, pen };
    }
    placed.push({ x: best.x, y: best.y, w: bw });
    ctx.fillStyle = 'rgba(17,24,39,0.95)'; ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.roundRect(best.x - bw * 0.5, best.y - bh * 0.5, bw, bh, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fecaca'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, best.x, best.y + 0.5);
    ctx.restore();
  }
}

export function renderVfx(ctx, s, vs, tSec) {
  const { map } = s;
  renderShotOverlay(ctx, s, tSec);
  renderEnemyIntents(ctx, s, tSec);
  if (s.phase === 'PLAYING' && s.preview && s.hoverTile) {
    const u = s.units.find((x) => x.id === s.activeUnitId && x.alive);
    if (u) {
      const p1 = tc(map, u.col, u.row, -22), p2 = tc(map, s.hoverTile.col, s.hoverTile.row, -20), col = s.preview.isLethal ? '#ef4444' : '#f97316', r = s.preview.isLethal ? 24 : 20;
      if (!s.shotOverlay?.chainArc) {
        arc(ctx, p1, p2, 30, col, 3.2, 1);
        arc(ctx, p1, p2, 30, '#fbbf24', 1.4, 1);
      }
      ctx.save(); ctx.translate(p2.x, p2.y); ctx.rotate(tSec * 0.9);
      ctx.strokeStyle = '#111827'; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.9;
      for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * (r - 6), Math.sin(a) * (r - 6)); ctx.lineTo(Math.cos(a) * (r + 6), Math.sin(a) * (r + 6)); ctx.stroke(); }
      ctx.restore();
    }
  }
  const stk = new Map();
  for (const ev of vs.items) {
    const t = ev.pinned ? 0.35 : Math.min(1, ev.age / ev.ttl);
    ctx.save(); ctx.globalAlpha = ev.pinned ? 1 : 1 - t * t;
    if (ev.type === 'projectile_arc' || ev.type === 'bolt_hit' || ev.type === 'overwatch_shot') {
      const p1 = tc(map, ev.fromCol, ev.fromRow, -24), p2 = tc(map, ev.toCol, ev.toRow, -20), c = ev.kind === 'oil' ? '#38bdf8' : ev.type === 'overwatch_shot' ? '#60a5fa' : '#fbbf24';
      arc(ctx, p1, p2, ev.type === 'projectile_arc' ? 56 : 16, c, 3); burst(ctx, p2.x, p2.y, 16, 6, 6, c, '#fff');
    } else if (ev.type === 'bolt_deflect') {
      if (!s.shotOverlay?.deflectArc) drawDeflect(ctx, map, ev);
    } else if (ev.type === 'ledge_debris' || ev.type === 'ledge_fracture' || ev.type === 'ledge_collapse') {
      const p = tc(map, ev.col, ev.row, -10);
      [[-18, -22], [16, -26], [-8, -32], [20, -14], [0, -18]].forEach(([dx, dy], i) => {
        ctx.fillStyle = i % 2 ? '#78716c' : '#ff5a1f'; ctx.strokeStyle = '#111827'; ctx.lineWidth = 1.4;
        ctx.fillRect(p.x + dx - 3, p.y + dy - 3, 6, 6); ctx.strokeRect(p.x + dx - 3, p.y + dy - 3, 6, 6);
      });
    } else if (ev.type === 'melee_hit' || ev.type === 'wall_slam') {
      const p = tc(map, ev.col ?? ev.toCol, ev.row ?? ev.toRow, -14);
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.ellipse(p.x, p.y, 16 + t * 28, 8 + t * 14, 0, 0, Math.PI * 2); ctx.stroke();
      burst(ctx, p.x, p.y - 6, 22, 8, 8, '#fde047', '#ea580c');
    } else if (ev.type === 'keg_blast' || ev.type === 'fire_burst' || ev.type === 'oil_ignite') {
      const p = tc(map, ev.col, ev.row, -12), k = ev.type === 'keg_blast', sr = k ? 26 : 14;
      ctx.fillStyle = 'rgba(26,22,24,0.74)'; ctx.beginPath(); ctx.arc(p.x - 10, p.y - 26 - t * 18, sr, 0, Math.PI * 2); ctx.arc(p.x + 12, p.y - 22 - t * 16, sr * 0.85, 0, Math.PI * 2); ctx.fill();
      burst(ctx, p.x, p.y - 10, k ? 38 : 22, k ? 15 : 9, 9, '#ff5a1f', '#fef08a');
      ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(p.x, p.y - 10, k ? 14 : 7, 0, Math.PI * 2); ctx.fill();
    } else if (ev.type === 'brace_aura' || ev.type === 'chasm_ko') {
      const p = tc(map, ev.col, ev.row, -10);
      ctx.strokeStyle = ev.type === 'brace_aura' ? '#38bdf8' : '#ef4444'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 18 + t * 24, 9 + t * 12, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (ev.type === 'floating_text') {
      const k = `${ev.col},${ev.row}`, slot = stk.get(k) ?? 0; stk.set(k, slot + 1);
      const p = tc(map, ev.col, ev.row, -72 - slot * 24), lift = ev.pinned ? 0 : t * 20, px = p.x + (ev.dx ?? 0), py = p.y + (ev.dy ?? 0) - lift;
      const sz = ev.size ?? 17;
      ctx.font = `800 ${sz}px ${FNT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.miterLimit = 2;
      if (ev.pill) {
        const pw = ctx.measureText(ev.text).width + 22, ph = sz + 12;
        ctx.fillStyle = '#dc2626'; ctx.strokeStyle = '#111827'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.roundRect(px - pw * 0.5, py - ph * 0.5, pw, ph, 6); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#fecaca'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.roundRect(px - pw * 0.5 + 2, py - ph * 0.5 + 2, pw - 4, ph - 4, 4); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.fillText(ev.text, px, py + 0.5);
      } else {
        ctx.lineWidth = Math.max(5, Math.round(sz * 0.3)); ctx.strokeStyle = '#090b10'; ctx.strokeText(ev.text, px, py);
        ctx.fillStyle = TONE[ev.tone] ?? '#f8fafc'; ctx.fillText(ev.text, px, py);
      }
    }
    ctx.restore();
  }
}

export function renderCalloutBanner(ctx, s, show) {
  if (s.phase !== 'PLAYING') return;
  const text = s.bannerCallout || s.preview?.calloutText || (show ? s.lastCallout : '');
  if (!text) return;
  const sub = s.bannerSub || (!s.bannerCallout && s.preview?.modifiers?.length ? s.preview.modifiers.join('   ·   ') : '');
  ctx.save();
  if (s.bannerStyle === 'parchment' || s.bannerStyle === 'miss_cream') {
    const isMiss = s.bannerStyle === 'miss_cream';
    let l1Sz = isMiss ? 27 : 22, l2Sz = isMiss ? 16.5 : 14.5, tw = 0, sw = 0;
    for (; l1Sz >= 18; l1Sz -= 1) { ctx.font = `800 ${l1Sz}px ${FNT}`; tw = ctx.measureText(text).width; if (tw <= 800) break; }
    for (; l2Sz >= 12; l2Sz -= 0.5) { ctx.font = `800 ${l2Sz}px ${FNT}`; sw = sub ? ctx.measureText(sub).width : 0; if (sw <= 808) break; }
    const cw = Math.max(isMiss ? 580 : 460, Math.min(856, Math.max(tw, sw) + 60)), ch = isMiss ? 74 : 70;
    const x = Math.max(220, Math.round(646 - cw * 0.5)), y = 58, cx = x + cw * 0.5;
    ctx.fillStyle = isMiss ? '#fffbeb' : '#fdf6e3';
    ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 9); ctx.fill();
    ctx.strokeStyle = isMiss ? '#dc2626' : '#1e293b'; ctx.lineWidth = isMiss ? 3 : 2.5; ctx.stroke();
    ctx.strokeStyle = '#d97706'; ctx.lineWidth = isMiss ? 2 : 1.5;
    ctx.beginPath(); ctx.roundRect(x + 4, y + 4, cw - 8, ch - 8, 6); ctx.stroke();
    ctx.font = `800 ${l1Sz}px ${FNT}`; ctx.textBaseline = 'middle';
    if (isMiss) {
      ctx.fillStyle = '#b91c1c'; ctx.textAlign = 'center'; ctx.fillText(text, cx, y + 25);
    } else {
      const parts = text.split(' · ');
      if (parts.length >= 2) {
        let curX = cx - tw * 0.5;
        ctx.textAlign = 'left';
        parts.forEach((p, idx) => {
          const segStr = idx < parts.length - 1 ? `${p} · ` : p;
          ctx.fillStyle = p.includes('DMG') || p.includes('KO') ? '#b91c1c' : '#0f172a';
          ctx.fillText(segStr, curX, y + 23);
          curX += ctx.measureText(segStr).width;
        });
      } else {
        ctx.fillStyle = '#0f172a'; ctx.textAlign = 'center'; ctx.fillText(text, cx, y + 23);
      }
    }
    if (sub) {
      ctx.font = `800 ${l2Sz}px ${FNT}`; ctx.fillStyle = isMiss ? '#111827' : '#0f172a'; ctx.textAlign = 'center';
      ctx.fillText(sub, cx, y + (isMiss ? 54 : 50));
    }
    ctx.restore();
    return;
  }
  const miss = text.startsWith('MISSED'), combo = text.includes('TREMOR') || text.includes('COLLAPSE') || text.includes('KO!') || text.includes('BURN');
  const bd = miss ? '#ef4444' : combo ? '#ff5a1f' : '#d4a84f', fg = miss ? '#fecaca' : combo ? '#fef08a' : '#f8fafc';
  let tw = 0;
  for (const sz of [22, 19, 17]) { ctx.font = `800 ${sz}px ${FNT}`; tw = ctx.measureText(text).width; if (tw <= 840) break; }
  const cw = Math.max(400, Math.min(920, tw + 52)), ch = sub ? 56 : 42, x = Math.round(640 - cw * 0.5), y = 58;
  ctx.fillStyle = 'rgba(17,24,39,0.95)'; ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 8); ctx.fill();
  ctx.strokeStyle = bd; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = bd; ctx.fillRect(x + 7, y + 9, 4, ch - 18); ctx.fillRect(x + cw - 11, y + 9, 4, ch - 18);
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 640, sub ? y + 19 : y + ch * 0.5 + 1);
  if (sub) { ctx.font = `700 11.5px ${FNT}`; ctx.fillStyle = '#cbd5e1'; ctx.fillText(sub, 640, y + 41); }
  ctx.restore();
}
