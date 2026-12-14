/** Unobstructed tactical HUD (Turn Queue, Objective Strip, Ability Bar) and Campaign Debrief modal. */
import { ABILITIES } from '../data/abilities.js';
import { CAMPAIGN_MAPS } from '../data/maps.js';
import { PLAYER_CLASSES } from '../data/units.js';
import { getBiomeTheme } from './boardRenderer.js';

const F = '"Segoe UI",system-ui,sans-serif', M = '"Consolas",monospace';
function panel(ctx, x, y, w, h, fill = 'rgba(13,17,24,0.9)', stroke = '#3b4252', r = 6, lw = 1.4) {
  ctx.save(); ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  ctx.restore();
}
function txt(ctx, s, x, y, font, fill, align = 'left') {
  ctx.save(); ctx.font = font; ctx.fillStyle = fill; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y); ctx.restore();
}
function glyph(ctx, u, cx, cy) {
  ctx.save(); ctx.fillStyle = u.team === 'player' ? '#264f8f' : '#991b1b';
  ctx.strokeStyle = u.team === 'player' ? '#d4a84f' : '#cbd5e1'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
  txt(ctx, (u.classId ?? u.archetypeId ?? '?').slice(0, 2).toUpperCase(), cx, cy + 0.5, `800 10px ${F}`, '#f8fafc', 'center');
}

function renderTop(ctx, s, muted, drawer, reg) {
  const rem = Math.max(0, s.stats.enemiesTotal - s.stats.enemiesDefeated);
  panel(ctx, 16, 12, 370, 38, 'rgba(13,17,24,0.92)', '#5a4a2c');
  txt(ctx, `MAP ${s.map.index}/${CAMPAIGN_MAPS.length} · ${s.map.name.toUpperCase()}`, 28, 31, `800 14px ${F}`, '#eab308');
  txt(ctx, getBiomeTheme(s.map.biome).label, 374, 31, `700 10px ${F}`, '#94a3b8', 'right');
  panel(ctx, 430, 12, 420, 38, 'rgba(13,17,24,0.94)', '#d4a84f', 6, 1.8);
  txt(ctx, `DEFEAT ${rem}/${s.stats.enemiesTotal} ENEMIES · TURN ${s.turn}`, 640, 31, `800 16px ${F}`, '#f8fafc', 'center');
  [[drawer ? 'CLOSE MAPS' : 'MAPS (8)', 'toggleMapMenu', 966, 94, drawer], ['[R] RESTART', 'restart', 1068, 104, 0], [muted ? '[M] MUTED' : '[M] SOUND', 'mute', 1180, 84, muted]].forEach(([l, a, x, w, on]) => {
    panel(ctx, x, 12, w, 38, on ? 'rgba(56,189,248,0.2)' : 'rgba(13,17,24,0.9)', on ? '#38bdf8' : '#3b4252');
    txt(ctx, l, x + w * 0.5, 31, `700 11px ${F}`, on ? '#e0f2fe' : '#cbd5e1', 'center');
    reg.push({ x, y: 12, w, h: 38, action: a });
  });
}

function renderQueue(ctx, s, reg) {
  const q = s.turnQueue.map((id) => s.units.find((u) => u.id === id)).filter((u) => u && u.alive).slice(0, 8);
  panel(ctx, 16, 68, 196, Math.max(92, 38 + q.length * 46), 'rgba(13,17,24,0.88)', '#334155');
  txt(ctx, 'TURN ORDER', 28, 86, `800 11px ${F}`, '#94a3b8');
  q.forEach((u, i) => {
    const ry = 100 + i * 46, act = u.id === s.activeUnitId, done = u.hasActedThisRound;
    panel(ctx, 24, ry, 180, 40, act ? 'rgba(212,168,79,0.18)' : done ? 'rgba(15,19,27,0.55)' : 'rgba(23,29,40,0.85)', act ? '#eab308' : u.team === 'player' ? '#2c4c7e' : '#6b2329', 5, act ? 1.8 : 1);
    glyph(ctx, u, 42, ry + 20);
    ctx.save(); if (done && !act) ctx.globalAlpha = 0.55;
    txt(ctx, u.name.toUpperCase(), 60, ry + 14, `700 12px ${F}`, act ? '#fef08a' : '#e2e8f0');
    ctx.fillStyle = '#1e293b'; ctx.fillRect(60, ry + 24, 92, 6);
    ctx.fillStyle = u.team === 'player' ? '#38bdf8' : '#ef4444'; ctx.fillRect(60, ry + 24, Math.round(92 * (u.hp / u.maxHp)), 6);
    txt(ctx, `${u.hp}/${u.maxHp}`, 196, ry + 27, `700 10px ${M}`, '#cbd5e1', 'right');
    ctx.restore();
    if (u.team === 'player' && !done) reg.push({ x: 24, y: ry, w: 180, h: 40, action: 'focusUnit', payload: u });
  });
}

function renderBottom(ctx, s, reg) {
  const u = s.units.find((x) => x.id === s.activeUnitId && x.alive);
  panel(ctx, 16, 624, 1248, 82, 'rgba(13,17,24,0.94)', '#475569', 8, 1.5);
  if (!u) return;
  glyph(ctx, u, 44, 654);
  txt(ctx, u.name.toUpperCase(), 64, 650, `800 16px ${F}`, u.team === 'player' ? '#fef08a' : '#fca5a5');
  txt(ctx, u.role, 64, 668, `600 11px ${F}`, '#94a3b8');
  txt(ctx, `HP ${u.hp}/${u.maxHp}  ARM ${u.armor + (u.statuses?.braceArmor ?? 0)}  MOV ${u.move}  RNG ${u.range}`, 28, 691, `700 12px ${M}`, '#cbd5e1');
  if (u.team !== 'player') return txt(ctx, 'ENEMY PHASE — RESOLVING TACTICAL MANEUVER…', 760, 665, `800 16px ${F}`, '#fca5a5', 'center');

  u.abilities.forEach((id, i) => {
    const ab = ABILITIES[id]; if (!ab) return;
    const x = 330 + i * 282, y = 634, sel = s.selectedAbilityId === id;
    panel(ctx, x, y, 270, 62, sel ? 'rgba(212,168,79,0.2)' : 'rgba(22,28,38,0.92)', sel ? '#eab308' : '#3b4252', 6, sel ? 2 : 1.2);
    txt(ctx, `[${i + 1}]`, x + 12, y + 20, `800 12px ${M}`, sel ? '#fde047' : '#94a3b8');
    txt(ctx, ab.name.toUpperCase(), x + 42, y + 20, `800 14px ${F}`, '#f8fafc');
    txt(ctx, ab.aoeRadius > 0 ? `RNG ${ab.range} · 3x3` : ab.range === 0 ? 'SELF · AURA' : `RNG ${ab.range}`, x + 258, y + 20, `700 11px ${M}`, '#fbbf24', 'right');
    txt(ctx, ab.description.length > 44 ? `${ab.description.slice(0, 42)}…` : ab.description, x + 12, y + 44, `600 11px ${F}`, '#cbd5e1');
    reg.push({ x, y, w: 270, h: 62, action: 'selectAbility', payload: id });
  });

  [['[TAB] NEXT', 'cycle', 904, 106, !u.hasMoved && !u.hasActed, 0], ['[Z] UNDO', 'undo', 1018, 96, Boolean(s.moveSnapshot) && !u.hasActed, 0], ['[SPACE] END TURN', 'endTurn', 1122, 130, 1, 1]].forEach(([l, a, x, w, on, p]) => {
    panel(ctx, x, 636, w, 58, p ? 'rgba(38,79,143,0.85)' : 'rgba(23,29,40,0.92)', p ? '#d4a84f' : on ? '#475569' : '#262d3a', 6, p ? 1.8 : 1.2);
    txt(ctx, l, x + w * 0.5, 665, `800 12px ${F}`, on ? '#f8fafc' : '#64748b', 'center');
    if (on) reg.push({ x, y: 636, w, h: 58, action: a });
  });
}

function renderDrawer(ctx, s, reg) {
  panel(ctx, 790, 58, 474, 338, 'rgba(11,14,20,0.96)', '#d4a84f', 8, 2);
  txt(ctx, '8-MAP QUARRY CAMPAIGN SELECT', 810, 82, `800 14px ${F}`, '#fde047');
  CAMPAIGN_MAPS.forEach((m, i) => {
    const x = 808 + (i % 2) * 224, y = 100 + Math.floor(i / 2) * 68, cur = s.mapIndex === i, clr = s.campaignCleared.includes(m.id);
    panel(ctx, x, y, 214, 58, cur ? 'rgba(212,168,79,0.22)' : 'rgba(22,28,38,0.92)', cur ? '#eab308' : clr ? '#38bdf8' : '#3b4252', 6, cur ? 1.8 : 1.2);
    txt(ctx, `${m.index}. ${m.name.toUpperCase()}`, x + 10, y + 22, `800 13px ${F}`, '#f8fafc');
    txt(ctx, `${getBiomeTheme(m.biome).label} ${clr ? '· CLEARED' : ''}`, x + 10, y + 42, `700 10px ${F}`, clr ? '#38bdf8' : '#94a3b8');
    reg.push({ x, y, w: 214, h: 58, action: 'selectMap', payload: i });
  });
}

function renderDebrief(ctx, s, reg) {
  ctx.fillStyle = 'rgba(8,10,15,0.84)'; ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 84, 34, 1112, 652, 'rgba(13,17,24,0.97)', '#d4a84f', 10, 2.2);
  panel(ctx, 290, 52, 700, 34, 'rgba(26,33,46,0.95)', '#eab308', 6, 1.5);
  txt(ctx, '8 TERRAIN MAPS · 4 CLASSES · 6 ENEMY TYPES · 8 ABILITIES', 640, 69, `800 15px ${F}`, '#fef08a', 'center');
  const v = s.phase === 'VICTORY';
  txt(ctx, s.lastCallout || (v ? 'VICTORY!' : 'DEFEAT'), 640, 118, `800 28px ${F}`, v ? '#fde047' : '#f87171', 'center');
  txt(ctx, '8-MAP TERRAIN CAMPAIGN', 114, 156, `800 13px ${F}`, '#cbd5e1');

  CAMPAIGN_MAPS.forEach((m, i) => {
    const x = 114 + (i % 4) * 268, y = 172 + Math.floor(i / 4) * 82, cur = s.mapIndex === i, clr = s.campaignCleared.includes(m.id);
    panel(ctx, x, y, 256, 72, cur ? 'rgba(212,168,79,0.2)' : clr ? 'rgba(30,58,95,0.35)' : 'rgba(20,25,34,0.92)', cur ? '#eab308' : clr ? '#38bdf8' : '#3b4252', 6, cur ? 2 : 1.2);
    txt(ctx, `${m.index}. ${m.name.toUpperCase()}`, x + 12, y + 22, `800 14px ${F}`, cur ? '#fef08a' : '#f8fafc');
    txt(ctx, getBiomeTheme(m.biome).label, x + 12, y + 42, `700 10px ${F}`, '#94a3b8');
    txt(ctx, clr ? '★ CLEARED' : cur ? '● CURRENT' : '○ AVAILABLE', x + 12, y + 58, `800 10px ${M}`, clr ? '#38bdf8' : cur ? '#fbbf24' : '#64748b');
    reg.push({ x, y, w: 256, h: 72, action: 'selectMap', payload: i });
  });

  txt(ctx, '4-CLASS ABILITY SYNERGY ROSTER', 114, 358, `800 13px ${F}`, '#cbd5e1');
  Object.values(PLAYER_CLASSES).forEach((cls, i) => {
    const x = 114 + i * 268, y = 374;
    panel(ctx, x, y, 256, 212, 'rgba(20,25,34,0.95)', '#3b4252', 7, 1.4);
    ctx.fillStyle = cls.palette.secondary; ctx.fillRect(x + 12, y + 12, 232, 5);
    ctx.fillStyle = cls.palette.trim; ctx.fillRect(x + 12, y + 12, 64, 5);
    txt(ctx, cls.name.toUpperCase(), x + 14, y + 36, `800 16px ${F}`, '#fef08a');
    txt(ctx, cls.role, x + 14, y + 54, `700 11px ${F}`, '#38bdf8');
    txt(ctx, `HP ${cls.stats.hp} · MOV ${cls.stats.move} · ARM ${cls.stats.armor}`, x + 14, y + 74, `700 11px ${M}`, '#94a3b8');
    cls.abilities.forEach((id, a) => {
      const ab = ABILITIES[id], ay = y + 94 + a * 52;
      panel(ctx, x + 12, ay, 232, 46, 'rgba(13,17,24,0.9)', '#2d3748', 5, 1);
      txt(ctx, ab.name, x + 20, ay + 16, `800 12px ${F}`, '#f8fafc');
      txt(ctx, ab.description.length > 36 ? `${ab.description.slice(0, 34)}…` : ab.description, x + 20, ay + 34, `600 10px ${F}`, '#cbd5e1');
    });
  });

  panel(ctx, 430, 610, 200, 52, '#264f8f', '#eab308', 7, 2);
  panel(ctx, 650, 610, 200, 52, '#1e2532', '#64748b', 7, 1.6);
  txt(ctx, 'NEXT MAP', 530, 636, `800 16px ${F}`, '#fef08a', 'center');
  txt(ctx, 'REPLAY', 750, 636, `800 16px ${F}`, '#f8fafc', 'center');
  reg.push({ x: 430, y: 610, w: 200, h: 52, action: 'nextMap' }, { x: 650, y: 610, w: 200, h: 52, action: 'replay' });
}

export function renderHud(ctx, session, uiState) {
  const reg = [];
  renderTop(ctx, session, uiState.isMuted, uiState.mapDrawerOpen, reg);
  if (session.phase === 'VICTORY' || session.phase === 'DEFEAT') { renderDebrief(ctx, session, reg); return reg; }
  renderQueue(ctx, session, reg);
  renderBottom(ctx, session, reg);
  if (uiState.mapDrawerOpen) renderDrawer(ctx, session, reg);
  return reg;
}
