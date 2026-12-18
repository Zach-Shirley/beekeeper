// The meadow scene: a canvas with sky, hills, hives, flower patches and flying bees.
import { FLOWERS, MEADOWS, STRAINS } from './data.js';
import * as S from './sim.js';

export let W = 800;
export let H = 460;
/** Narrow screens get a narrower, taller meadow so hives and flowers stay big enough to tap. */
export function setSize(cssW, cssH) {
  W = cssW < 600 ? 470 : cssW / Math.max(1, cssH) < 1.25 ? 640 : 800;
  H = Math.round(Math.max(400, Math.min(560, (W * cssH) / Math.max(1, cssW))));
}
const Y = () => H - 460; // vertical offset for the ground layout

/** Where things sit in the scene, in logical units. */
export function layout(s, m) {
  const plots = s.meadows[m].plots;
  const rows = plots.length > 7 ? 2 : 1;
  const per = Math.ceil(plots.length / rows);
  const pl = plots.map((_, i) => {
    const r = Math.floor(i / per);
    const c = i % per;
    const n = r === rows - 1 ? plots.length - per * (rows - 1) : per;
    const span = W - 40;
    const w = Math.min(96, span / n - 8);
    const x = W / 2 - (n * (w + 8) - 8) / 2 + c * (w + 8);
    const y = (rows === 2 ? 352 + r * 54 : 380) + Y();
    return { x, y, w, h: 44 };
  });
  const hs = S.hivesIn(s, m);
  const max = MEADOWS[m].hives;
  const hv = hs.map((h, i) => {
    const gap = Math.min(130, (W - 50) / Math.max(hs.length, Math.min(max, 4)));
    const x = W / 2 - ((hs.length - 1) * gap) / 2 + i * gap;
    return { id: h.id, x, y: 300 + Y() };
  });
  return { plots: pl, hives: hv };
}

const bees = [];
let lastMeadow = null;

function seasonColors(season, M) {
  const c = { sky: M.sky, grass: M.grass, dark: M.grassDark, hill: '#8fbf6a', hill2: '#a9cf84' };
  if (season === 'autumn') Object.assign(c, { sky: '#f0dcc0', grass: '#c3b062', dark: '#a8924a', hill: '#c48d4b', hill2: '#d6a65e' });
  if (season === 'winter') Object.assign(c, { sky: '#dde6ee', grass: '#eef2f5', dark: '#d2dbe3', hill: '#e4eaef', hill2: '#f4f7f9' });
  if (season === 'spring') Object.assign(c, { hill: '#9fd07a', hill2: '#bde39b' });
  return c;
}

function drawHive(g, h, x, y, full, sel, tsec) {
  const boxes = 1 + h.supers;
  const bw = 56;
  const bh = 16;
  const baseY = y + 26;
  // stand
  g.fillStyle = '#7a5a3a';
  g.fillRect(x - bw / 2 + 4, baseY, 6, 14);
  g.fillRect(x + bw / 2 - 10, baseY, 6, 14);
  g.fillRect(x - bw / 2 - 2, baseY - 4, bw + 4, 6);
  // brood box is taller; supers stack on top
  const colors = ['#f6e7c8', '#f2dcb1', '#efd3a0'];
  let top = baseY - 4;
  for (let i = 0; i < boxes; i++) {
    const hh = i === 0 ? 28 : bh;
    top -= hh;
    g.fillStyle = colors[i % 3];
    g.fillRect(x - bw / 2, top, bw, hh);
    g.strokeStyle = '#b8955f';
    g.lineWidth = 1.5;
    g.strokeRect(x - bw / 2 + 0.5, top + 0.5, bw - 1, hh - 1);
    g.fillStyle = '#c9a56b';
    g.fillRect(x - 10, top + hh / 2 - 1.5, 20, 3);
  }
  // entrance
  g.fillStyle = '#4a3420';
  g.fillRect(x - 12, baseY - 9, 24, 4);
  // roof
  g.fillStyle = '#b5523b';
  g.beginPath();
  g.moveTo(x - bw / 2 - 6, top);
  g.lineTo(x, top - 14);
  g.lineTo(x + bw / 2 + 6, top);
  g.closePath();
  g.fill();
  // honey gauge
  const frac = Math.min(1, S.hiveHoney(h) / S.hiveCap(h));
  g.fillStyle = 'rgba(60,40,20,.25)';
  g.fillRect(x + bw / 2 + 4, baseY - 44, 6, 40);
  g.fillStyle = frac > 0.95 ? '#f0a020' : '#f5c242';
  g.fillRect(x + bw / 2 + 4, baseY - 4 - 40 * frac, 6, 40 * frac);
  if (h.queen) {
    g.fillStyle = h.queen === 'royal' || h.queen === 'crown' ? '#8a4fd1' : STRAINS[h.queen].heritage ? '#2f8f83' : '#d4a017';
    crown(g, x, top - 22);
  }
  if (h.mites) badge(g, x - bw / 2 - 2, top + 6, '#c0392b', '!');
  if (h.starving) badge(g, x - bw / 2 - 2, top + 22, '#2c7bb6', '❄');
  if (full) {
    // honey drips from a full hive
    const d = (tsec * 0.8) % 1;
    g.fillStyle = '#f0a020';
    g.beginPath();
    g.ellipse(x - bw / 2 + 6, baseY - 6 + d * 16, 2.2, 3 + d * 1.5, 0, 0, Math.PI * 2);
    g.fill();
    const p = 0.5 + 0.5 * Math.sin(tsec * 4);
    g.strokeStyle = `rgba(255,190,40,${0.4 + 0.5 * p})`;
    g.lineWidth = 3;
    g.strokeRect(x - bw / 2 - 5, top - 18, bw + 10, baseY - top + 22);
  }
  if (sel) {
    g.strokeStyle = 'rgba(80,50,20,.55)';
    g.setLineDash([4, 4]);
    g.lineWidth = 2;
    g.strokeRect(x - bw / 2 - 8, top - 21, bw + 16, baseY - top + 40);
    g.setLineDash([]);
  }
  g.fillStyle = 'rgba(60,40,20,.75)';
  g.font = 'bold 13px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(`${h.id}`, x, baseY + 28);
  if (h.queen) {
    // breed label under the number
    g.font = '600 10px system-ui, sans-serif';
    const lab = STRAINS[h.queen].label, lw = g.measureText(lab).width + 8;
    g.fillStyle = 'rgba(255,250,235,.85)';
    g.beginPath(); g.roundRect ? g.roundRect(x - lw / 2, baseY + 32, lw, 12, 6) : g.rect(x - lw / 2, baseY + 32, lw, 12); g.fill();
    g.fillStyle = STRAINS[h.queen].heritage ? '#2f6f66' : 'rgba(90,60,20,.8)';
    g.fillText(lab, x, baseY + 41.5);
  }
  return top;
}

function crown(g, x, y) {
  g.beginPath();
  g.moveTo(x - 8, y + 8);
  g.lineTo(x - 8, y);
  g.lineTo(x - 4, y + 4);
  g.lineTo(x, y - 2);
  g.lineTo(x + 4, y + 4);
  g.lineTo(x + 8, y);
  g.lineTo(x + 8, y + 8);
  g.closePath();
  g.fill();
}

function badge(g, x, y, color, text) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, 7, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff';
  g.font = 'bold 10px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(text, x, y + 3.5);
}

function drawPlot(g, p, pos, season, idx, tsec, colors) {
  const { x, y, w, h } = pos;
  g.fillStyle = season === 'winter' ? '#cfc6bd' : '#8b6a4a';
  roundRect(g, x, y, w, h, 8);
  g.fill();
  if (!p) {
    g.strokeStyle = 'rgba(255,255,255,.6)';
    g.setLineDash([5, 4]);
    g.lineWidth = 1.5;
    roundRect(g, x + 3, y + 3, w - 6, h - 6, 6);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.font = 'bold 20px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('+', x + w / 2, y + h / 2 + 7);
    return;
  }
  const F = FLOWERS[p.f];
  const bloom = F.seasons.includes(season);
  const n = Math.max(4, Math.floor(w / 13));
  for (let k = 0; k < n * 2; k++) {
    const r = Math.floor(k / n);
    const c = k % n;
    const fx = x + 8 + (c + (r ? 0.5 : 0)) * ((w - 16) / n);
    const fy = y + 14 + r * 16 + ((idx * 7 + k * 13) % 5);
    const sway = Math.sin(tsec * 1.6 + k + idx) * 1.5;
    g.strokeStyle = season === 'winter' ? '#9aa79a' : colors.dark;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(fx, fy + 10);
    g.lineTo(fx + sway, fy);
    g.stroke();
    if (bloom) flowerHead(g, F, fx + sway, fy);
    else {
      g.fillStyle = season === 'winter' ? '#b9c4b9' : colors.dark;
      g.beginPath();
      g.arc(fx + sway, fy, 2, 0, Math.PI * 2);
      g.fill();
    }
  }
}

function dot(g, x, y, r) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

/** Each flower has its own silhouette so meadows read at a glance. */
function flowerHead(g, F, x, y) {
  const shape = F.shape || 'blossom';
  if (shape === 'spike') {
    g.fillStyle = F.color;
    for (let k = 0; k < 4; k++) dot(g, x + (k % 2 ? 0.8 : -0.8), y - k * 3.2, 2.1 - k * 0.25);
    g.fillStyle = F.center;
    dot(g, x, y - 10, 1);
    return;
  }
  if (shape === 'big') {
    g.fillStyle = F.color;
    for (let a = 0; a < 8; a++) {
      const an = (a / 8) * Math.PI * 2;
      dot(g, x + Math.cos(an) * 4.2, y + Math.sin(an) * 4.2, 2.4);
    }
    g.fillStyle = F.center;
    dot(g, x, y, 3.2);
    return;
  }
  if (shape === 'puff') {
    g.fillStyle = F.center;
    dot(g, x, y, 3.6);
    g.fillStyle = F.color;
    dot(g, x, y - 0.5, 3);
    return;
  }
  if (shape === 'clover') {
    g.fillStyle = F.center;
    dot(g, x - 1.6, y + 0.6, 2.2);
    dot(g, x + 1.6, y + 0.6, 2.2);
    g.fillStyle = F.color;
    dot(g, x, y - 1.2, 2.4);
    return;
  }
  if (shape === 'cluster') {
    g.fillStyle = F.color;
    for (let k = 0; k < 6; k++) dot(g, x - 3.5 + k * 1.4, y - Math.sin((k / 5) * Math.PI) * 2.6, 1.6);
    g.fillStyle = F.center;
    dot(g, x, y - 2.2, 1.1);
    return;
  }
  g.fillStyle = F.color;
  for (let a = 0; a < 5; a++) {
    const an = (a / 5) * Math.PI * 2;
    dot(g, x + Math.cos(an) * 3, y + Math.sin(an) * 3, 2.6);
  }
  g.fillStyle = F.center;
  dot(g, x, y, 1.8);
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Keep a population of animated bees in step with the meadow. */
function syncBees(s, m, L, season, weather) {
  if (lastMeadow !== m) { bees.length = 0; lastMeadow = m; }
  const hs = S.hivesIn(s, m);
  const blooming = s.meadows[m].plots.map((p, i) => (p && FLOWERS[p.f].seasons.includes(season) ? i : -1)).filter((i) => i >= 0);
  const out = !weather.rain && blooming.length;
  hs.forEach((h, hi) => {
    // ~1 visible bee per 600 real bees, at most 14 per hive; a few stay home in rain or winter.
    const want = out ? Math.min(14, Math.max(2, Math.round(h.pop / 600 / 3))) : 2;
    const mine = bees.filter((b) => b.hive === h.id);
    for (let i = mine.length; i < want; i++) {
      const hp = L.hives[hi];
      bees.push({ hive: h.id, x: hp.x + (Math.random() - 0.5) * 20, y: hp.y + 10, tx: 0, ty: 0, state: 'home', t: Math.random() * 3, phase: Math.random() * 6, load: 0 });
    }
    if (mine.length > want) {
      let extra = mine.length - want;
      for (let i = bees.length - 1; i >= 0 && extra > 0; i--) if (bees[i].hive === h.id && bees[i].state === 'home') { bees.splice(i, 1); extra--; }
    }
  });
  for (let i = bees.length - 1; i >= 0; i--) if (!hs.some((h) => h.id === bees[i].hive)) bees.splice(i, 1);
  return { blooming, out };
}

let tLast = 0;
/** Draw a frame. `ui` carries the selection and the floating texts. */
export function draw(g, s, m, ui, now) {
  const dt = Math.min(0.05, tLast ? (now - tLast) / 1000 : 0.016);
  tLast = now;
  const tsec = now / 1000;
  const se = S.seasonOf(s.t);
  const season = se.id;
  const M = MEADOWS[m];
  const C = seasonColors(season, M);
  const weather = S.weatherNow(s);
  const L = layout(s, m);

  // sky
  const sky = g.createLinearGradient(0, 0, 0, 260 + Y());
  ui.skyTop = weather.rain ? '#9fb0bd' : C.sky;
  sky.addColorStop(0, ui.skyTop);
  sky.addColorStop(1, '#fdf6e3');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  // sun or clouds
  if (!weather.rain && season !== 'winter') {
    g.fillStyle = weather.heat ? '#ffcf4a' : '#ffe58a';
    g.beginPath();
    g.arc(W - 110, 70, 30, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,.85)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 230 + tsec * (6 + i * 2)) % (W + 200)) - 100;
    cloud(g, cx, 50 + i * 22 + (i % 2) * 10, 1 + (i % 3) * 0.3);
  }
  // distant mountains and birds fill the sky on tall scenes
  mountains(g, season);
  birds(g, tsec, season);
  // hills (drawn for 800 wide, stretched to fit; shifted down on tall scenes)
  g.save();
  g.translate(0, Y());
  g.scale(W / 800, 1);
  g.fillStyle = C.hill2;
  g.beginPath();
  g.moveTo(0, 220);
  g.quadraticCurveTo(200, 140, 420, 210);
  g.quadraticCurveTo(620, 260, 800, 180);
  g.lineTo(800, 260);
  g.lineTo(0, 260);
  g.fill();
  g.fillStyle = C.hill;
  g.beginPath();
  g.moveTo(0, 250);
  g.quadraticCurveTo(260, 190, 520, 245);
  g.quadraticCurveTo(680, 270, 800, 235);
  g.lineTo(800, 280);
  g.lineTo(0, 280);
  g.fill();
  if (m === 'orchard' || m === 'hill') trees(g, m, season, C);
  if (m === 'home') cottage(g, season, tsec);
  if (m === 'river') willows(g, season);
  if (m === 'royal') topiary(g, season, tsec);
  // field
  g.restore();
  g.fillStyle = C.grass;
  g.fillRect(0, 268 + Y(), W, H - 268 - Y());
  g.fillStyle = C.dark;
  for (let i = 0; i < 60; i++) {
    const x = (i * 137) % W;
    const y = 275 + Y() + ((i * 53) % 180);
    g.fillRect(x, y, 2, 5);
  }
  if (m === 'river') {
    g.save();
    g.translate(0, Y());
    g.scale(W / 800, 1);
    g.fillStyle = season === 'winter' ? '#c9dde8' : '#6fb3d6';
    g.beginPath();
    g.moveTo(0, 262);
    g.bezierCurveTo(250, 250, 500, 290, 800, 262);
    g.lineTo(800, 276);
    g.bezierCurveTo(500, 304, 250, 264, 0, 276);
    g.fill();
    g.restore();
  }

  // plots
  s.meadows[m].plots.forEach((p, i) => drawPlot(g, p, L.plots[i], season, i, tsec, C));
  // hives
  const hs = S.hivesIn(s, m);
  const hk = (ui.hk = Math.min(1.3, (L.hives.length > 1 ? Math.abs(L.hives[1].x - L.hives[0].x) : 130) / 84));
  hs.forEach((h, i) => {
    g.save();
    g.translate(L.hives[i].x, L.hives[i].y + 40);
    g.scale(hk, hk);
    drawHive(g, h, 0, -40, S.hiveHoney(h) >= S.hiveCap(h) * 0.95, ui.sel === h.id, tsec);
    g.restore();
  });

  // swarm cloud
  if (s.swarm && s.swarm.meadow === m) {
    const hi = hs.findIndex((h) => h.id === s.swarm.hive);
    if (hi >= 0) {
      const cx = L.hives[hi].x + 50;
      const cy = 190 + Y();
      for (let k = 0; k < 40; k++) {
        const a = tsec * 3 + k;
        bee(g, cx + Math.cos(a * 1.3 + k) * (14 + (k % 7) * 3), cy + Math.sin(a * 1.7 + k * 2) * (10 + (k % 5) * 2), tsec + k, 0.8);
      }
      g.fillStyle = 'rgba(80,50,20,.85)';
      g.font = 'bold 12px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText('Swarm! Tap to catch', cx, cy - 34);
      ui.swarmHit = { x: cx - 50, y: cy - 50, w: 100, h: 80 };
    }
  } else ui.swarmHit = null;

  // bees
  const { blooming, out } = syncBees(s, m, L, season, weather);
  for (const b of bees) {
    const hi = hs.findIndex((h) => h.id === b.hive);
    const hp = L.hives[hi];
    if (!hp) continue;
    if (b.state === 'home') {
      b.t -= dt;
      b.x += (hp.x + Math.sin(tsec * 2 + b.phase) * 22 - b.x) * dt * 2;
      b.y += (hp.y - 30 + Math.cos(tsec * 2.6 + b.phase) * 12 - b.y) * dt * 2;
      if (b.t <= 0 && out) {
        const pi = blooming[Math.floor(Math.random() * blooming.length)];
        const pp = L.plots[pi];
        b.tx = pp.x + 8 + Math.random() * (pp.w - 16);
        b.ty = pp.y + 8 + Math.random() * 20;
        b.state = 'out';
      } else if (b.t <= 0) b.t = 1 + Math.random() * 2;
    } else if (b.state === 'out' || b.state === 'back') {
      const tx = b.state === 'out' ? b.tx : hp.x + (Math.random() - 0.5) * 6;
      const ty = b.state === 'out' ? b.ty : hp.y + 22;
      const dx = tx - b.x;
      const dy = ty - b.y;
      const d = Math.hypot(dx, dy);
      const sp = 120 * dt;
      if (d < sp + 1) {
        if (b.state === 'out') { b.state = 'sip'; b.t = 0.6 + Math.random() * 1.2; }
        else { b.state = 'home'; b.t = 0.5 + Math.random() * 2; b.load = 0; }
      } else {
        b.x += (dx / d) * sp + Math.sin(tsec * 9 + b.phase) * 0.6;
        b.y += (dy / d) * sp + Math.cos(tsec * 11 + b.phase) * 0.8;
      }
    } else if (b.state === 'sip') {
      b.t -= dt;
      b.x = b.tx + Math.sin(tsec * 5 + b.phase) * 2;
      b.y = b.ty + Math.cos(tsec * 6 + b.phase) * 1.5;
      if (b.t <= 0) { b.state = 'back'; b.load = 1; }
    }
    bee(g, b.x, b.y, tsec + b.phase, 1, b.load, tintOf(s, b.hive));
  }

  // weather
  if (weather.rain) {
    g.strokeStyle = 'rgba(70,100,140,.45)';
    g.lineWidth = 1.2;
    for (let i = 0; i < 90; i++) {
      const x = (i * 97 + tsec * 60) % W;
      const y = (i * 53 + tsec * 420) % H;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - 3, y + 10);
      g.stroke();
    }
  }
  if (weather.frost) {
    g.fillStyle = 'rgba(200,225,245,.22)';
    g.fillRect(0, 0, W, H);
  }
  if (season === 'winter') {
    g.fillStyle = 'rgba(255,255,255,.9)';
    for (let i = 0; i < 50; i++) {
      const x = (i * 83 + Math.sin(tsec + i) * 20 + tsec * 10) % W;
      const y = (i * 41 + tsec * 30) % H;
      g.beginPath();
      g.arc(x, y, 1.8, 0, Math.PI * 2);
      g.fill();
    }
  }

  // floating texts
  for (let i = ui.floats.length - 1; i >= 0; i--) {
    const f = ui.floats[i];
    f.age += dt;
    if (f.age > 1.6) { ui.floats.splice(i, 1); continue; }
    g.globalAlpha = 1 - f.age / 1.6;
    g.fillStyle = f.color || '#5a3a10';
    g.font = 'bold 15px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(f.text, f.x, f.y - f.age * 30);
    g.globalAlpha = 1;
  }
  return L;
}

/** The keeper's cottage with a little honey stall, on the home hills. */
function cottage(g, season, tsec) {
  const x = 610;
  const y = 214;
  g.fillStyle = season === 'winter' ? '#f2f4f6' : '#f3e6cc';
  g.fillRect(x, y, 70, 40);
  g.fillStyle = season === 'winter' ? '#e9eef2' : '#9c4a35';
  g.beginPath();
  g.moveTo(x - 8, y);
  g.lineTo(x + 35, y - 28);
  g.lineTo(x + 78, y);
  g.fill();
  g.fillStyle = '#6b4a30';
  g.fillRect(x + 30, y + 18, 12, 22);
  g.fillStyle = '#bfe0ef';
  g.fillRect(x + 8, y + 12, 14, 11);
  g.fillRect(x + 50, y + 12, 14, 11);
  g.fillStyle = '#8a6a50';
  g.fillRect(x + 52, y - 26, 7, 14);
  // chimney smoke
  g.fillStyle = 'rgba(255,255,255,.6)';
  for (let k = 0; k < 3; k++) {
    const a = (tsec * 0.4 + k / 3) % 1;
    g.beginPath();
    g.arc(x + 56 + a * 14, y - 30 - a * 26, 3 + a * 5, 0, Math.PI * 2);
    g.fill();
  }
  // stall with striped awning and jars
  const sx = x - 70;
  const sy = y + 14;
  g.fillStyle = '#8a6a50';
  g.fillRect(sx, sy + 8, 3, 20);
  g.fillRect(sx + 41, sy + 8, 3, 20);
  for (let k = 0; k < 5; k++) {
    g.fillStyle = k % 2 ? '#fff4dc' : '#d9573e';
    g.fillRect(sx - 2 + k * 9.6, sy, 9.6, 9);
  }
  g.fillStyle = '#a87a4f';
  g.fillRect(sx - 2, sy + 20, 48, 6);
  g.fillStyle = '#f0a92a';
  for (let k = 0; k < 4; k++) g.fillRect(sx + 3 + k * 10, sy + 13, 6, 7);
  // fence
  g.strokeStyle = season === 'winter' ? '#c9b8a6' : '#a3825f';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(470, 262);
  g.lineTo(800, 252);
  g.moveTo(470, 256);
  g.lineTo(800, 246);
  for (let k = 0; k < 12; k++) { g.moveTo(476 + k * 28, 266 - k * 0.9); g.lineTo(476 + k * 28, 248 - k * 0.9); }
  g.stroke();
}

function topiary(g, season, tsec) {
  for (let i = 0; i < 6; i++) {
    const x = 60 + i * 140;
    const y = 250;
    g.fillStyle = '#8a6a50';
    g.fillRect(x - 6, y - 4, 12, 10);
    g.fillStyle = season === 'winter' ? '#dfe7df' : '#4f8a46';
    g.beginPath();
    g.arc(x, y - 14, 11, 0, Math.PI * 2);
    g.arc(x, y - 34, 8, 0, Math.PI * 2);
    g.fill();
  }
  fountain(g, 550, 248, season, tsec);
}

/** A two-tier stone fountain with arcs of water (frozen still in winter). */
function fountain(g, x, y, season, tsec) {
  const stone = '#e6dfcf';
  const shade = '#bdb39d';
  const water = season === 'winter' ? '#dff0fa' : '#8fcbea';
  // basin
  g.fillStyle = shade;
  g.beginPath(); g.ellipse(x, y, 46, 11, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = stone;
  g.fillRect(x - 46, y - 14, 92, 14);
  g.beginPath(); g.ellipse(x, y - 14, 46, 10, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = water;
  g.beginPath(); g.ellipse(x, y - 14, 39, 7, 0, 0, Math.PI * 2); g.fill();
  // column and upper bowl
  g.fillStyle = stone;
  g.fillRect(x - 5, y - 46, 10, 32);
  g.fillStyle = shade;
  g.beginPath(); g.ellipse(x, y - 46, 20, 6, 0, 0, Math.PI); g.fill();
  g.fillStyle = stone;
  g.beginPath(); g.ellipse(x, y - 48, 20, 5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = water;
  g.beginPath(); g.ellipse(x, y - 48, 15, 3, 0, 0, Math.PI * 2); g.fill();
  // finial
  g.fillStyle = stone;
  g.fillRect(x - 2, y - 60, 4, 12);
  g.beginPath(); g.arc(x, y - 61, 3.5, 0, Math.PI * 2); g.fill();
  if (season === 'winter') {
    // icicles
    g.fillStyle = '#f4fbff';
    for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(x + k * 5 - 2, y - 45); g.lineTo(x + k * 5 + 2, y - 45); g.lineTo(x + k * 5, y - 38 - Math.abs(k)); g.fill(); }
    return;
  }
  // jets: water rises from the finial and falls into the upper bowl, then spills to the basin
  g.strokeStyle = 'rgba(160,215,245,.85)';
  g.lineWidth = 1.6;
  for (const dir of [-1, 1]) {
    g.beginPath(); g.moveTo(x, y - 63); g.quadraticCurveTo(x + dir * 9, y - 76, x + dir * 15, y - 50); g.stroke();
    g.beginPath(); g.moveTo(x + dir * 19, y - 47); g.quadraticCurveTo(x + dir * 27, y - 44, x + dir * 31, y - 16); g.stroke();
  }
  // droplets running along the arcs
  g.fillStyle = 'rgba(255,255,255,.95)';
  for (let k = 0; k < 6; k++) {
    const u = (tsec * 0.9 + k / 6) % 1;
    const dir = k % 2 ? 1 : -1;
    const ax = x + dir * (u * 15);
    const ay = y - 63 - 13 * 4 * u * (1 - u) * 1.4 + u * 13;
    g.beginPath(); g.arc(ax, ay, 1.4, 0, Math.PI * 2); g.fill();
    const bx = x + dir * (19 + u * 12);
    const by = y - 47 + u * u * 31;
    g.beginPath(); g.arc(bx, by, 1.2, 0, Math.PI * 2); g.fill();
  }
  // ripples
  g.strokeStyle = 'rgba(255,255,255,.6)';
  g.lineWidth = 1;
  const r = (tsec * 0.6) % 1;
  g.beginPath(); g.ellipse(x - 28, y - 14, 3 + r * 7, 1 + r * 2, 0, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.ellipse(x + 28, y - 14, 3 + ((r + 0.5) % 1) * 7, 1 + ((r + 0.5) % 1) * 2, 0, 0, Math.PI * 2); g.stroke();
}

function willows(g, season) {
  for (let i = 0; i < 4; i++) {
    const x = 80 + i * 210;
    const y = 232 + (i % 2) * 8;
    g.fillStyle = '#6b4a30';
    g.fillRect(x - 3, y - 10, 6, 26);
    g.strokeStyle = season === 'winter' ? '#d8dee2' : season === 'autumn' ? '#c9a24a' : '#7fae5a';
    g.lineWidth = 2;
    for (let k = -6; k <= 6; k++) {
      g.beginPath();
      g.moveTo(x, y - 18);
      g.quadraticCurveTo(x + k * 4, y - 26, x + k * 3.2, y + 8 - Math.abs(k));
      g.stroke();
    }
  }
}

function mountains(g, season) {
  const base = 230 + Y();
  const peaks = [[-40, 120], [90, 70], [210, 115], [330, 55], [470, 105], [600, 65], [730, 110], [860, 80]];
  g.fillStyle = season === 'winter' ? '#c9d3dc' : season === 'autumn' ? '#c7b29a' : '#a9bccb';
  g.beginPath();
  g.moveTo(-60, base);
  for (const [x, h] of peaks) g.lineTo((x * W) / 800, base - 150 + h);
  g.lineTo(W + 60, base);
  g.closePath();
  g.fill();
  // snow caps
  g.fillStyle = 'rgba(255,255,255,.85)';
  for (let i = 1; i < peaks.length - 1; i++) {
    const [x, h] = peaks[i];
    if (h > 90) continue;
    const px = (x * W) / 800;
    const py = base - 150 + h;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px - 16, py + 18);
    g.lineTo(px - 5, py + 14);
    g.lineTo(px + 3, py + 20);
    g.lineTo(px + 15, py + 16);
    g.closePath();
    g.fill();
  }
}

function birds(g, tsec, season) {
  if (season === 'winter') return;
  g.strokeStyle = 'rgba(70,60,50,.55)';
  g.lineWidth = 1.4;
  for (let f = 0; f < 2; f++) {
    const fx = ((tsec * (14 + f * 5) + f * 400) % (W + 300)) - 150;
    const fy = 70 + f * 50 + Math.sin(tsec * 0.3 + f) * 10 + Math.max(0, Y()) * 0.4;
    for (let k = 0; k < 5; k++) {
      const x = fx - Math.abs(k - 2) * 14 - k * 2;
      const y = fy + Math.abs(k - 2) * 8 + (k % 2) * 3;
      const flap = Math.sin(tsec * 6 + k + f) * 2.5;
      g.beginPath();
      g.moveTo(x - 6, y - flap);
      g.quadraticCurveTo(x - 3, y - 3, x, y);
      g.quadraticCurveTo(x + 3, y - 3, x + 6, y - flap);
      g.stroke();
    }
  }
}

function cloud(g, x, y, k) {
  g.beginPath();
  g.arc(x, y, 14 * k, 0, Math.PI * 2);
  g.arc(x + 16 * k, y - 6 * k, 18 * k, 0, Math.PI * 2);
  g.arc(x + 34 * k, y, 13 * k, 0, Math.PI * 2);
  g.fill();
}

function trees(g, m, season, C) {
  for (let i = 0; i < 7; i++) {
    const x = 40 + i * 120 + (i % 2) * 30;
    const y = 238 + (i % 3) * 6;
    g.fillStyle = '#6b4a30';
    g.fillRect(x - 3, y - 4, 6, 18);
    if (m === 'orchard') {
      g.fillStyle = season === 'winter' ? '#e8eef2' : season === 'autumn' ? '#d08a3a' : '#6fa65a';
      g.beginPath();
      g.arc(x, y - 12, 16, 0, Math.PI * 2);
      g.fill();
      if (season === 'spring') {
        g.fillStyle = '#fbd5df';
        for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(x - 10 + ((k * 7) % 20), y - 20 + ((k * 5) % 16), 2.4, 0, Math.PI * 2); g.fill(); }
      }
      if (season === 'autumn' || season === 'summer') {
        g.fillStyle = '#c8402b';
        for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x - 8 + k * 5, y - 8 - (k % 2) * 8, 2.2, 0, Math.PI * 2); g.fill(); }
      }
    } else {
      g.fillStyle = season === 'winter' ? '#e8eef2' : '#5d8a4e';
      g.beginPath();
      g.moveTo(x - 12, y + 2);
      g.lineTo(x, y - 30);
      g.lineTo(x + 12, y + 2);
      g.fill();
    }
  }
}

const tintOf = (s, id) => {
  const h = s.hives.find((x) => x.id === id);
  return h && h.queen && STRAINS[h.queen].heritage ? STRAINS[h.queen].tint : '#f2b616';
};

function bee(g, x, y, t, scale = 1, load = 0, tint = '#f2b616') {
  const flap = Math.sin(t * 40) > 0;
  g.fillStyle = 'rgba(255,255,255,.75)';
  g.beginPath();
  g.ellipse(x - 1, y - 3 * scale, 2.6 * scale, (flap ? 3.4 : 1.6) * scale, -0.4, 0, Math.PI * 2);
  g.ellipse(x + 2, y - 3 * scale, 2.6 * scale, (flap ? 3.4 : 1.6) * scale, 0.4, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = tint;
  g.beginPath();
  g.ellipse(x, y, 4 * scale, 2.8 * scale, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#2b2116';
  g.fillRect(x - 1.2 * scale, y - 2.6 * scale, 1.4 * scale, 5.2 * scale);
  g.fillRect(x + 1.4 * scale, y - 2.2 * scale, 1.2 * scale, 4.4 * scale);
  if (load) {
    g.fillStyle = '#f7d774';
    g.beginPath();
    g.arc(x - 1, y + 3 * scale, 1.4 * scale, 0, Math.PI * 2);
    g.fill();
  }
}

/** What is at a logical point: a hive, a plot or the swarm. */
export function hitTest(s, m, L, ui, x, y) {
  if (ui.swarmHit && x >= ui.swarmHit.x && x <= ui.swarmHit.x + ui.swarmHit.w && y >= ui.swarmHit.y && y <= ui.swarmHit.y + ui.swarmHit.h) return { kind: 'swarm' };
  for (let i = 0; i < L.plots.length; i++) {
    const p = L.plots[i];
    if (x >= p.x - 4 && x <= p.x + p.w + 4 && y >= p.y - 4 && y <= p.y + p.h + 4) return { kind: 'plot', i };
  }
  const hs = S.hivesIn(s, m);
  for (let i = 0; i < L.hives.length; i++) {
    const h = L.hives[i];
    const k = ui.hk || 1;
    const tall = (40 + 16 * hs[i].supers + 24) * k;
    if (Math.abs(x - h.x) < 40 * k && y <= h.y + 44 && y >= h.y + 26 - tall) return { kind: 'hive', id: h.id };
  }
  return null;
}
