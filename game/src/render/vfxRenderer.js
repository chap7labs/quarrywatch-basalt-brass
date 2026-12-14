/** Live & showcase VFX renderer plus high-contrast Hero Combat Callout Banner. */
import { getElevation, gridToScreen } from '../tactics/gridMath.js';
import { BOARD_CAMERA } from './boardRenderer.js';

const TONE = { fire: '#fb923c', brass: '#fde047', crimson: '#f87171', cobalt: '#60a5fa', amber: '#fbbf24', slate: '#e2e8f0' };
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

export function renderVfx(ctx, s, vs, tSec) {
  const { map } = s;
  if (s.phase === 'PLAYING' && s.preview && s.hoverTile) {
    const u = s.units.find((x) => x.id === s.activeUnitId && x.alive);
    if (u) {
      const p1 = tc(map, u.col, u.row, -22), p2 = tc(map, s.hoverTile.col, s.hoverTile.row, -20), col = s.preview.isLethal ? '#ef4444' : '#f97316', r = s.preview.isLethal ? 24 : 20;
      arc(ctx, p1, p2, 30, col, 3.2, 1);
      arc(ctx, p1, p2, 30, '#fbbf24', 1.4, 1);
      ctx.save(); ctx.translate(p2.x, p2.y); ctx.rotate(tSec * 0.9); ctx.strokeStyle = col; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.8;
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
      const p1 = tc(map, ev.fromCol, ev.fromRow, -22), pc = tc(map, ev.coverCol, ev.coverRow, -20), pd = { x: pc.x + 26, y: pc.y - 38 };
      arc(ctx, p1, pc, 20, 'rgba(248,250,252,0.9)', 2.8);
      ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(pc.x, pc.y); ctx.lineTo(pd.x, pd.y); ctx.stroke();
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(pd.x - 10, pd.y + 14); ctx.lineTo(pd.x, pd.y); ctx.stroke();
      burst(ctx, pc.x, pc.y, 20, 7, 7, '#fde047', '#ef4444');
    } else if (ev.type === 'melee_hit' || ev.type === 'wall_slam') {
      const p = tc(map, ev.col ?? ev.toCol, ev.row ?? ev.toRow, -14);
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.ellipse(p.x, p.y, 16 + t * 28, 8 + t * 14, 0, 0, Math.PI * 2); ctx.stroke();
      burst(ctx, p.x, p.y - 6, 22, 8, 8, '#fde047', '#ea580c');
    } else if (ev.type === 'keg_blast' || ev.type === 'fire_burst' || ev.type === 'oil_ignite') {
      const p = tc(map, ev.col, ev.row, -12), k = ev.type === 'keg_blast', sr = k ? 24 : 13;
      ctx.fillStyle = 'rgba(30,26,28,0.72)'; ctx.beginPath(); ctx.arc(p.x - 10, p.y - 26 - t * 18, sr, 0, Math.PI * 2); ctx.arc(p.x + 12, p.y - 22 - t * 16, sr * 0.85, 0, Math.PI * 2); ctx.fill();
      burst(ctx, p.x, p.y - 10, k ? 34 : 20, k ? 14 : 8, 9, '#f97316', '#fde047');
      ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(p.x, p.y - 10, k ? 12 : 6, 0, Math.PI * 2); ctx.fill();
    } else if (ev.type === 'brace_aura' || ev.type === 'chasm_ko') {
      const p = tc(map, ev.col, ev.row, -10);
      ctx.strokeStyle = ev.type === 'brace_aura' ? '#38bdf8' : '#ef4444'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 18 + t * 24, 9 + t * 12, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (ev.type === 'floating_text') {
      const k = `${ev.col},${ev.row}`, slot = stk.get(k) ?? 0; stk.set(k, slot + 1);
      const p = tc(map, ev.col, ev.row, -68 - slot * 22), lift = ev.pinned ? 0 : t * 20, px = p.x + (ev.dx ?? 0), py = p.y + (ev.dy ?? 0) - lift;
      ctx.font = '800 15px "Segoe UI",system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = '#090b10'; ctx.strokeText(ev.text, px, py);
      ctx.fillStyle = TONE[ev.tone] ?? '#f8fafc'; ctx.fillText(ev.text, px, py);
    }
    ctx.restore();
  }
}

export function renderCalloutBanner(ctx, s, show) {
  if (s.phase !== 'PLAYING') return;
  const text = s.bannerCallout || s.preview?.calloutText || (show ? s.lastCallout : '');
  if (!text) return;
  const miss = text.startsWith('MISSED'), combo = text.startsWith('COMBO') || text.includes('KO!') || text.includes('BURN');
  const bd = miss ? '#ef4444' : combo ? '#f59e0b' : '#d4a84f', fg = miss ? '#fecaca' : combo ? '#fef08a' : '#f8fafc';
  ctx.save(); ctx.font = '800 21px "Segoe UI",system-ui,sans-serif';
  let tw = ctx.measureText(text).width;
  if (tw > 760) { ctx.font = '800 18px "Segoe UI",system-ui,sans-serif'; tw = ctx.measureText(text).width; }
  const mods = s.preview?.modifiers ?? [], hm = mods.length > 0 && !s.bannerCallout, cw = Math.max(360, Math.min(840, tw + 44)), ch = hm ? 52 : 40, x = Math.round(640 - cw * 0.5), y = 62;
  ctx.fillStyle = 'rgba(13,17,24,0.94)'; ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 7); ctx.fill();
  ctx.strokeStyle = bd; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.fillStyle = bd; ctx.fillRect(x + 6, y + 8, 4, ch - 16); ctx.fillRect(x + cw - 10, y + 8, 4, ch - 16);
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 640, hm ? y + 18 : y + ch * 0.5 + 1);
  if (hm) { ctx.font = '700 11px "Segoe UI",system-ui,sans-serif'; ctx.fillStyle = '#cbd5e1'; ctx.fillText(mods.join('   ·   '), 640, y + 38); }
  ctx.restore();
}
