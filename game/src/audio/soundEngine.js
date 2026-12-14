/**
 * Offline Web Audio API procedural sound synthesizer for QUARRYWATCH: Basalt & Brass.
 */

let ctx = null;
let muted = false;

function ensureCtx() {
  if (muted || typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) ctx = new AudioCtx();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, endFreq, dur, type = 'triangle', gainPeak = 0.12, delay = 0) {
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
  gain.gain.setValueAtTime(0.001, t0);
  gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, filterFreq, gainPeak = 0.14) {
  const ac = ensureCtx();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(filterFreq, ac.currentTime);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(gainPeak, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  src.start();
}

export function unlockAudio() {
  ensureCtx();
}

export function setMuted(flag) {
  muted = Boolean(flag);
  return muted;
}

export function isMuted() {
  return muted;
}

export function playStep() {
  tone(170, 95, 0.07, 'triangle', 0.08);
}

export function playBolt() {
  tone(780, 240, 0.12, 'sawtooth', 0.09);
  tone(420, 180, 0.09, 'triangle', 0.07, 0.03);
}

export function playBash() {
  tone(150, 48, 0.18, 'square', 0.13);
  noiseBurst(0.14, 520, 0.15);
}

export function playExplosion() {
  tone(110, 32, 0.36, 'sawtooth', 0.16);
  noiseBurst(0.38, 920, 0.22);
}

export function playMiss() {
  tone(980, 1420, 0.09, 'sine', 0.08);
  tone(1320, 620, 0.11, 'triangle', 0.07, 0.05);
}

export function playHit() {
  tone(240, 75, 0.14, 'sawtooth', 0.12);
  noiseBurst(0.1, 1400, 0.1);
}

export function playVictory() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
    tone(f, f * 1.01, 0.24, 'triangle', 0.11, idx * 0.09);
  });
}
