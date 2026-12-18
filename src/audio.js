// Small generated sound effects (no files). Muting is remembered in localStorage.
import { MUTE_KEY } from './data.js';

let ctx = null;
export let muted = false;
try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch {}

export function setMuted(v) {
  muted = v;
  try { localStorage.setItem(MUTE_KEY, v ? '1' : '0'); } catch {}
  if (ctx) (v ? ctx.suspend() : ctx.resume()).catch(() => {});
}

function ac() {
  if (muted) return null;
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    ctx = new A();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, dur, { type = 'sine', vol = 0.08, at = 0, slide = 0 } = {}) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  harvest() { tone(420, 0.18, { type: 'triangle', slide: 1.6, vol: 0.07 }); tone(660, 0.12, { at: 0.08, vol: 0.05 }); },
  coin() { tone(988, 0.09, { type: 'square', vol: 0.03 }); tone(1319, 0.16, { type: 'square', vol: 0.03, at: 0.07 }); },
  sow() { tone(300, 0.12, { type: 'triangle', slide: 0.7, vol: 0.06 }); },
  buy() { tone(523, 0.1, { vol: 0.06 }); tone(784, 0.16, { vol: 0.05, at: 0.08 }); },
  ach() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { vol: 0.05, at: i * 0.09, type: 'triangle' })); },
  buzz() { tone(180, 0.35, { type: 'sawtooth', vol: 0.015, slide: 1.1 }); },
  nope() { tone(200, 0.14, { type: 'square', vol: 0.03, slide: 0.8 }); },
};
