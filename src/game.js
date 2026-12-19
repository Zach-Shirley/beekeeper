// Beekeeper UI: loop, saving, offline progress and the panel tabs.
import { ACHIEVEMENTS, BREED_UNLOCKS, FLOWERS, FLOWER_IDS, GOALS, HIVE, LINES, MEADOWS, MEADOW_IDS, PRODUCTS, SAVE_KEY, SEASON_LEN, SEASON_NAMES, STRAINS, UPGRADES, WAX_PRICE } from './data.js';
import * as S from './sim.js';
import { draw, hitTest, setSize, W, H } from './scene.js';
import { muted, setMuted, sfx } from './audio.js';

// ---------- formatting ----------
const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc'];
export function fmt(n, dec = 0) {
  if (!isFinite(n)) return '∞';
  const neg = n < 0;
  n = Math.abs(n);
  let out;
  if (n < 1000) out = n < 10 && dec ? n.toFixed(dec) : Math.floor(n).toString();
  else {
    const e = Math.min(UNITS.length - 1, Math.floor(Math.log10(n) / 3));
    const v = n / 1000 ** e;
    out = (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v).toString()) + UNITS[e];
  }
  return (neg ? '-' : '') + out;
}
const lb = (n) => `${n < 10 ? n.toFixed(1) : fmt(n)} lb`;
const coins = (n) => `${fmt(n, 1)}¢`;
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dur = (sec) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? `${h}h ${m}m` : m ? `${m}m` : `${Math.floor(sec)}s`;
};

// ---------- state ----------
let s = load();
const ui = { tab: 'hives', meadow: 'home', sel: null, floats: [], sow: null, panelHtml: '', pointerDown: false, dirty: true };
let paused = false;
let L = null;

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY));
    return S.migrate(raw);
  } catch { return null; }
}
function save() {
  if (!s) return;
  s.lastSeen = Date.now();
  s.paused = paused;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch {}
}

// ---------- DOM ----------
const $ = (q) => document.querySelector(q);
const canvas = $('#meadow');
const g = canvas.getContext('2d');
const panel = $('#panel');
const tabs = $('#tabs');

function fitCanvas() {
  const r = canvas.getBoundingClientRect();
  setSize(r.width, r.height);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
}
window.addEventListener('resize', fitCanvas);

function toast(text, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = text;
  $('#toasts').prepend(el);
  setTimeout(() => el.classList.add('out'), 3600);
  setTimeout(() => el.remove(), 4200);
  while ($('#toasts').children.length > 2) $('#toasts').lastChild.remove();
}

function floatText(text, x, y, color) {
  ui.floats.push({ text, x, y, age: 0, color });
}

// ---------- start / title ----------
function startNew() {
  s = S.newGame();
  ui.meadow = 'home';
  ui.tab = 'hives';
  $('#title').classList.add('hidden');
  save();
  toast('Your bees are out foraging. <b>Tap the hive</b> to take its honey, then sell it at the Stall.');
  ui.dirty = true;
}

function showTitle() {
  $('#title').classList.remove('hidden');
  $('#continue').hidden = !s;
}

// ---------- offline ----------
function catchUp(seconds, announce) {
  if (seconds < 2) return;
  const r = S.runOffline(s, seconds);
  if (!announce || r.counted < 60) return;
  const rows = [
    ['Away', dur(r.away) + (r.capped ? ` (counted ${dur(r.counted)}, the cap)` : '')],
    r.harvested > 0.05 ? ['Honey harvested', lb(r.harvested)] : null,
    r.earned > 0.5 ? ['Coins earned', coins(r.earned)] : null,
    r.made ? ['Made at the bench', fmt(r.made)] : null,
    Math.abs(r.stored) > 0.1 ? ['Honey waiting in hives', (r.stored >= 0 ? '+' : '') + lb(r.stored)] : null,
    ['Bees', (r.bees >= 0 ? '+' : '') + fmt(r.bees)],
    r.years >= 1 ? ['Seasons passed', `${fmt(r.years * 4)} (${fmt(r.winters)} winter${r.winters === 1 ? '' : 's'})`] : null,
  ].filter(Boolean);
  const notesOut = [];
  const mites = s.hives.filter((h) => h.mites).map((h) => h.id);
  if (mites.length) notesOut.push(`🪲 Mites in hive${mites.length > 1 ? 's' : ''} ${mites.join(', ')}: treat them in the Hives tab.`);
  const full = s.hives.filter((h) => S.hiveHoney(h) >= S.hiveCap(h) * 0.95).length;
  if (full) notesOut.push(`🍯 ${full} hive${full > 1 ? 's are' : ' is'} full and waiting to be harvested.`);
  if (r.starved) notesOut.push(`❄ ${r.starved} hive${r.starved > 1 ? 's' : ''} ran short of food in winter. Feed syrup or keep a bigger reserve.`);
  $('#offline h2').textContent = 'While you were away'; $('#offline-ok').textContent = 'Back to the bees';
  $('#offline-body').innerHTML = `<table>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>` +
    (r.achs.length ? `<p>Achievements: ${r.achs.map(esc).join(', ')}</p>` : '') +
    notesOut.map((t) => `<p class="small">${t}</p>`).join('') +
    (!S.lvl(s, 'extractor') ? '<p class="hint">Hives only fill while you are away. The <b>Honey extractor</b> in the shop harvests for you, and the <b>Stall keeper</b> sells.</p>' : '') +
    (r.capped ? `<p class="hint">Offline time is capped at ${S.offlineCapSeconds(s) / 3600} hours.</p>` : '');
  $('#offline').classList.remove('hidden');
}

// ---------- actions ----------
function act(name, arg, arg2, ev) {
  const before = s.money;
  let ok = true;
  switch (name) {
    case 'tab': ui.tab = arg; break;
    case 'meadow': ui.meadow = arg; ui.sel = null; break;
    case 'harvest': {
      const got = S.harvest(s, +arg);
      ok = got > 0;
      if (ok) {
        sfx.harvest();
        const p = L?.hives.find((h) => h.id === +arg);
        if (p) floatText(`+${lb(got)}`, p.x, p.y - 40);
        if (s.stats.earned === 0 && !ui.toldSell) { ui.toldSell = true; toast('Now open the <b>Stall</b> tab and sell your honey.'); }
      }
      else toast('Nothing to take yet' + (['autumn', 'winter'].includes(S.seasonOf(s.t).id) ? ' (the winter reserve stays in the hive)' : '') + '.');
      break;
    }
    case 'harvestAll': { const got = S.harvestAll(s); ok = got > 0; if (ok) { sfx.harvest(); toast(`Harvested ${lb(got)} of honey.`); } break; }
    case 'super': ok = S.addSuper(s, +arg); break;
    case 'feed': ok = S.feedSyrup(s, +arg); break;
    case 'feedShort': { const n = S.feedShort(s); ok = n > 0; if (ok) toast(`Fed ${n} batch${n > 1 ? 'es' : ''} of syrup.${s.hives.some((x) => S.winterShort(s, x) > 0.05) ? ' Some hives are still short: earn more and feed again.' : ' Every hive has enough for winter.'}`, 'green'); break; }
    case 'autoRes': { const h = s.hives.find((x) => x.id === +arg); if (h) h.manualRes = false; break; }
    case 'reserve': { const h = s.hives.find((x) => x.id === +arg); if (h) { h.reserve = S.reserveOf(s, h); h.manualRes = true; } if (h) h.reserve = Math.max(0, Math.min(S.hiveCap(h), h.reserve + +arg2)); break; }
    case 'treat': ok = S.treatMites(s, +arg); break;
    case 'build': ok = S.buildHive(s, ui.meadow); if (ok) toast('A new hive joins the meadow.'); break;
    case 'plot': ui.sow = +arg; ui.tab = 'meadow'; break;
    case 'sow': ok = S.sow(s, ui.meadow, ui.sow, arg); if (ok) { sfx.sow(); ui.sow = null; } break;
    case 'cancelSow': ui.sow = null; break;
    case 'replant': { const r = S.bestReplant(s, ui.meadow); ok = S.doReplant(s, r); if (ok) { sfx.sow(); toast(`Plot ${r.i + 1} now grows ${FLOWERS[r.to].name}.`, 'green'); } break; }
    case 'seeds': ok = S.buySeeds(s, arg); if (ok) toast(`${FLOWERS[arg].name} seeds bought. Sow them in any plot.`); break;
    case 'addPlot': ok = S.addPlot(s, ui.meadow); break;
    case 'buyMeadow': ok = S.buyMeadow(s, arg); if (ok) { ui.meadow = arg; toast(`${MEADOWS[arg].name} is yours, with a starter hive.`); } break;
    case 'sellHoney': { const v = S.sellHoney(s, arg); ok = v > 0; break; }
    case 'sellWax': ok = S.sellWax(s) > 0; break;
    case 'sellProducts': ok = S.sellProducts(s) > 0; break;
    case 'fill': { const v = S.fillOrder(s, +arg); ok = v > 0; if (ok) toast(`Order filled for ${coins(v)}.`, 'green'); break; }
    case 'clearLine': { const n = S.clearLine(s, arg); ok = n > 0; if (ok) toast(`Cancelled ${n} waiting job${n > 1 ? 's' : ''}; ingredients returned.`); break; }
    case 'sellAll': { const v = S.sellAll(s); ok = v > 0; if (ok) toast(`Sold everything for ${coins(v)}.`); break; }
    case 'craft': { const n = S.craft(s, arg, arg2 === '-' ? null : arg2, +(ev?.dataset.n || 1)); ok = n > 0; break; }
    case 'upgrade': ok = S.buyUpgrade(s, arg); if (ok) toast(`<b>${UPGRADES[arg].name}</b>: ${UPGRADES[arg].blurb}`); break;
    case 'rear': ok = S.rearQueen(s, arg); break;
    case 'install': ok = S.installQueen(s, +arg, +arg2); if (ok) toast(`Hive ${arg2} has a new ${STRAINS[s.hives.find((h) => h.id === +arg2).queen].name}.`); break;
    case 'swarm': ok = S.catchSwarm(s); if (ok) toast('Swarm caught in a new hive!'); else toast('No room for another hive in this meadow.'); break;
    case 'select': ui.sel = ui.sel === +arg ? null : +arg; break;
    case 'pause': togglePause(); break;
    case 'mute': setMuted(!muted); updateTop(); break;
    case 'prestige': {
      const g = S.favourGain(s);
      if (!g) { ok = false; break; }
      const f0 = s.favour || 0;
      const nm = Object.keys(s.meadows).length - 1, nq = s.hives.filter((x) => x.queen).length + s.yard.queens.length;
      const lose = [`${s.hives.length} hive${s.hives.length === 1 ? '' : 's'}`, nm ? `${nm} extra meadow${nm === 1 ? '' : 's'}${s.meadows.royal ? ' (Royal Garden included)' : ''}` : null, 'all shop upgrades', nq ? `${nq} queen${nq === 1 ? '' : 's'}` : null, `${coins(s.money)} in hand`, S.stars(s) ? `${S.stars(s)} warrant star${S.stars(s) > 1 ? 's' : ''}` : null].filter(Boolean).join(', ');
      if (!confirm(`Sell the apiary for +${g} royal favour?\n\nPrices ×${(1 + f0 * 0.1).toFixed(1)} → ×${(1 + (f0 + g) * 0.1).toFixed(1)}, flowers ×${(1 + f0 * 0.05).toFixed(2)} → ×${(1 + (f0 + g) * 0.05).toFixed(2)}, for good.\n\nYou give up: ${lose}. You start again with one hive in the Home Meadow and replay the goals.\nYou keep: royal favour, achievements, records and heritage breeds (a queen of your strongest one comes with the new apiary).`)) break;
      const old = s;
      s = S.sellApiary(s);
      ui.meadow = 'home'; ui.sel = null; ui.tab = 'hives'; ui.earnHist = [];
      save();
      sfx.ach();
      $('#offline h2').textContent = 'Apiary sold';
      $('#offline-body').innerHTML = `<p>👑 <b>+${g} royal favour</b>, ${s.favour} in all.</p><p>Every price is now ×${(1 + s.favour * 0.1).toFixed(1)} and every flower gives ×${(1 + s.favour * 0.05).toFixed(2)} nectar, for good.</p><p class="small">That run earned ${coins(old.stats.earned)}${old.warrantAt != null ? ` and reached the warrant in ${dur(old.warrantAt)}` : ''}. A fresh hive waits in the Home Meadow.</p>${s.yard.queens.length ? `<p>🧬 Waiting in the Queens tab: ${s.yard.queens.map((q) => STRAINS[q].name).join(', ')}.</p>` : ''}${Object.keys(s.breeds).filter((b) => !old.breeds?.[b]).map((b) => `<p><b>New heritage breed: ${STRAINS[b].name}</b> (${STRAINS[b].blurb.toLowerCase()}).</p>`).join('')}`;
      $('#offline-ok').textContent = 'Start the new apiary';
      $('#offline').classList.remove('hidden');
      break;
    }
    case 'reset':
      if (confirm('Start a new apiary? Your current save will be erased.')) { localStorage.removeItem(SAVE_KEY); s = null; showTitle(); }
      break;
    default: ok = false;
  }
  if (!ok && name !== 'harvest' && name !== 'swarm') sfx.nope();
  if (ok && s && s.money > before + 0.001 && (name.startsWith('sell') || name === 'fill')) sfx.coin();
  if (ok && s && s.money < before - 0.001) sfx.buy();
  if (s) notes(S.checkAchievements(s));
  ui.dirty = true;
  updateTop();
  if (s) renderPanel(true);
}

function togglePause() {
  paused = !paused;
  $('#paused').classList.toggle('hidden', !paused);
  $('#pauseBtn').textContent = paused ? '▶' : '❚❚';
  $('#pauseBtn').setAttribute('aria-label', paused ? 'Resume' : 'Pause');
  save();
}

function notes(list) {
  if (!s) return;
  for (const n of list) {
    if (n.kind === 'ach') { sfx.ach(); toast(`🏆 Achievement: <b>${esc(n.name)}</b>`, 'gold'); }
    if (n.kind === 'goal') toast(`✔ Goal done: ${esc(n.text)}`, 'green');
    if (n.kind === 'season') toast(seasonLine(n.season));
    if (n.kind === 'season' && (n.season === 'autumn' || n.season === 'winter')) { const k = s.hives.filter((x) => S.winterShort(s, x) > 0.05).length; if (k) toast(`❄ ${k} hive${k > 1 ? 's are' : ' is'} short of winter food. See the Hives tab.`, 'red'); }
    if (n.kind === 'rain') toast('🌧 Rain shower: the bees stay home for a while.');
    if (n.kind === 'frost') toast(S.lvl(s, 'wraps') ? '🥶 Hard frost. Your winter wraps keep the hives snug.' : s.t < 600 ? '🥶 A light frost: the bees burn a little more food. Later winters bite harder; winter wraps in the Shop help.' : '🥶 Hard frost: hives burn 50% more food for a while. Check winter food in the Hives tab.');
    if (n.kind === 'breed') { sfx.ach(); toast(`🧬 Heritage breed unlocked: <b>${esc(n.name)}</b>. See the Queens tab.`, 'gold'); }
    if (n.kind === 'star') { sfx.ach(); toast(`⭐ Warrant star ${n.n}! Every stall price is now 10% higher.`, 'gold'); }
    if (n.kind === 'heat') toast('☀️ Warm spell: flowers give more nectar.');
    if (n.kind === 'mites') toast(`🪲 Mites in hive ${n.hive}. Treat them in the Hives tab.`, 'red');
    if (n.kind === 'wasps') toast(`Wasps robbed hive ${n.hive}. Wasp traps in the shop stop this.`, 'red');
    if (n.kind === 'swarm') { sfx.buzz(); toast(`🐝 Hive ${n.hive} is swarming! Tap the swarm in the meadow to catch it.`, 'gold'); }
    if (n.kind === 'starving') toast(`❄ Hive ${n.hive} has run out of food. Feed it syrup!`, 'red');
    if (n.kind === 'order' && n.order.royal) toast(`👑 Royal commission: ${esc(n.order.who)} wants ${orderName(n.order)} for ${coins(S.orderPay(s, n.order))}. See the Stall tab.`, 'gold');
    else if (n.kind === 'order') toast(`📜 New order: ${esc(n.order.who)} wants ${orderName(n.order)} for ${coins(S.orderPay(s, n.order))}. See the Stall tab.`);
    if (n.kind === 'queen') toast(`👑 A ${STRAINS[n.strain].name} is ready in the yard.`, 'gold');
    ui.dirty = true;
  }
}

function seasonLine(id) {
  return {
    spring: '🌱 Spring: dandelions, clover and blossom. Colonies grow fast.',
    summer: '☀️ Summer: the busiest season. Lavender, sunflowers, linden. Winter is two seasons away (about 5 minutes).',
    autumn: '🍂 Autumn: winter in 2½ minutes. Harvests now leave a winter reserve in each hive.',
    winter: '❄ Winter: bees cluster and eat their stores. Feed syrup to any hive that runs short.',
  }[id];
}

// ---------- top bar ----------
function updateTop() {
  if (!s) return;
  const se = S.seasonOf(s.t);
  $('#money').textContent = coins(s.money);
  const hist = ui.earnHist || [];
  const rate = hist.length > 1 ? ((hist.at(-1).e - hist[0].e) / Math.max(1, hist.at(-1).t - hist[0].t)) * 60 : 0;
  const span = hist.length > 1 ? hist.at(-1).t - hist[0].t : 0;
  ui.rate = span >= 20 ? rate : 0;
  $('#rate').textContent = span >= 20 && rate > 0.05 ? `+${coins(rate)}/min` : '';
  $('#season').textContent = se.id === 'autumn' ? `${SEASON_NAMES[se.id]} · ❄ in ${clock((1 - se.frac) * SEASON_LEN)}` : `${SEASON_NAMES[se.id]} · year ${se.year}`;
  $('#seasonBar').style.width = `${(se.frac * 100).toFixed(1)}%`;
  $('#seasonBar').className = se.id;
  $('#muteBtn').textContent = muted ? '🔇' : '🔊';
  $('#muteBtn').setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
  const goal = S.currentGoal(s);
  $('#goal').innerHTML = goal ? `<span>${s.favour ? `👑${s.favour} · ` : ''}Goal ${s.goal + 1}/${GOALS.length}</span> ${esc(goalText(goal))}${goalHint(goal) ? ` <i>(${esc(goalHint(goal))})</i>` : ''}` : `<span>Royal warrant${S.stars(s) ? ` ${'★'.repeat(Math.min(S.stars(s), 5))}${S.stars(s) > 5 ? `×${S.stars(s)}` : ''}` : ''}</span> Next star at ${coins(S.nextStarAt(s))} earned (+10% on every price each)${s.meadows.royal ? '' : '. The Royal Garden is open to you'}. Or sell the apiary for +${S.favourGain(s)} 👑 favour (Goals tab).`;
  const w = S.weatherNow(s);
  $('#weather').textContent = w.rain ? '🌧' : w.heat ? '☀️' : w.frost ? '🥶' : '';
  // meadow switcher
  const ms = Object.keys(s.meadows);
  $('#meadows').innerHTML = ms.length > 1 ? ms.map((m) => `<button data-act="meadow" data-a="${m}" class="${m === ui.meadow ? 'on' : ''}">${MEADOWS[m].name}${attention(m) ? ' •' : ''}</button>`).join('') : '';
}

function attention(m) {
  return S.hivesIn(s, m).some((h) => h.mites || h.starving || S.hiveHoney(h) >= S.hiveCap(h) * 0.95) || (s.swarm && s.swarm.meadow === m);
}

// ---------- panel ----------
const btn = (act, label, { a = '', b = '', dis = false, cls = '', n = '' } = {}) =>
  `<button data-act="${act}" data-a="${esc(a)}" data-b="${esc(b)}"${n ? ` data-n="${n}"` : ''} class="${cls}"${dis ? ' disabled' : ''}>${label}</button>`;
const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const cost = (c) => `<span class="cost">${coins(c)}</span>`;

function hivesTab() {
  const m = ui.meadow;
  const hs = S.hivesIn(s, m);
  const se = S.seasonOf(s.t).id;
  const fx = S.forage(s)[m];
  const max = MEADOWS[m].hives;
  let h = `<div class="row head"><span><b>${MEADOWS[m].name}</b>: ${hs.length}/${max} hives, ${fmt(hs.reduce((a, x) => a + x.pop, 0))} bees</span>
    <div class="sp"></div>${btn('harvestAll', 'Harvest all')}</div>`;
  h += `<p class="hint">${forageLine(fx)}</p>`;
  const short = s.hives.filter((x) => S.winterShort(s, x) > 0.05);
  if (short.length) {
    const lbs = short.reduce((a, x) => a + S.winterShort(s, x), 0);
    const feeds = short.reduce((a, x) => a + Math.min(Math.ceil(S.winterShort(s, x) / 10), Math.max(0, Math.ceil((60 - (x.feed || 0)) / 10))), 0);
    h += `<div class="card alert">❄ ${short.length === 1 ? `Hive ${short[0].id} is` : `${short.length} hives are`} short of winter food by ${lb(lbs)} in all. Bees that run out shrink. Leave honey in them, or feed syrup. ${btn('feedShort', `Feed all short hives ~${coins(feeds * S.syrupCost(s))}`, { cls: 'gold', dis: s.money < S.syrupCost(s) })}</div>`;
  }
  if (s.swarm) h += `<div class="card alert">🐝 Hive ${s.swarm.hive} in ${MEADOWS[s.swarm.meadow].name} is swarming. ${btn('swarm', 'Catch the swarm', { cls: 'gold' })}</div>`;
  for (const x of hs) {
    const honey = S.hiveHoney(x);
    const cap = S.hiveCap(x);
    const need = S.winterNeed(s, x);
    const food = honey + (x.feed || 0);
    const winterish = se === 'autumn' || se === 'winter';
    const short = winterish && food < need;
    const kinds = Object.entries(x.honey).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([f]) => FLOWERS[f].name).join(', ');
    h += `<div class="card hive ${ui.sel === x.id ? 'sel' : ''}">
      <div class="row"><b>Hive ${x.id}</b> ${x.queen ? `<span class="tag q" title="${STRAINS[x.queen].name}">👑 ${STRAINS[x.queen].label}</span>` : ''}${x.mites ? '<span class="tag red">mites</span>' : ''}${x.starving ? '<span class="tag blue">starving</span>' : ''}
      <div class="sp"></div><span class="muted">${fmt(x.pop)} of ${fmt(S.popCap(x))} bees</span></div>
      <div class="bar"><i style="width:${Math.min(100, (honey / cap) * 100).toFixed(1)}%"></i><span>${lb(honey)} / ${lb(cap)}${kinds ? ` · ${kinds}` : ''}</span></div>
      ${winterish ? `<div class="row small ${short ? 'warn' : 'ok'}">Winter food: ${lb(food)} of ${lb(need)} needed${x.feed ? ` (incl. ${lb(x.feed)} syrup)` : ''}. Harvest leaves ${lb(S.reserveOf(s, x))}${x.manualRes ? ' (set by hand)' : ' (auto)'}.
        ${btn('reserve', '−5', { a: x.id, b: -5, cls: 'mini' })}${btn('reserve', '+5', { a: x.id, b: 5, cls: 'mini' })}${x.manualRes ? btn('autoRes', 'Auto', { a: x.id, cls: 'mini' }) : ''}</div>` : ''}
      <div class="row btns">${btn('harvest', 'Harvest', { a: x.id, dis: honey < 0.05 })}
      ${x.supers < HIVE.maxSupers ? btn('super', `+ Super ${cost(S.superCost(x))}`, { a: x.id, dis: s.money < S.superCost(x) }) : '<span class="muted small">Max supers</span>'}
      ${winterish || x.starving ? btn('feed', `Feed syrup ${cost(S.syrupCost(s))}`, { a: x.id, dis: s.money < S.syrupCost(s) || (x.feed || 0) >= 60, cls: short ? 'gold' : '' }) : ''}
      ${x.mites ? btn('treat', `Treat mites ${cost(S.mitesCost(s))}`, { a: x.id, dis: s.money < S.mitesCost(s), cls: 'red' }) : ''}</div></div>`;
  }
  if (hs.length < max) h += `<div class="row">${btn('build', `Build a hive ${cost(S.hiveCost(s))}`, { dis: s.money < S.hiveCost(s), cls: 'big' })}</div>`;
  else h += '<p class="hint">This meadow is full of hives. Open another meadow in the Meadow tab.</p>';
  return h;
}

function forageLine(fx) {
  if (!fx) return '';
  const w = S.weatherNow(s);
  if (w.rain) return '🌧 Raining: the bees stay home until it stops.';
  if (fx.S === 0) return S.seasonOf(s.t).id === 'winter' ? '❄ Nothing blooms in winter (only winter heath, on Heather Hill). The bees live on stored honey.' : 'Nothing here is in bloom this season. Sow flowers that bloom now (Meadow tab).';
  const empty = s.meadows[ui.meadow].plots.filter((p) => !p).length;
  const advice = fx.D > fx.S
    ? `Your bees could carry more than your flowers give${empty ? `: sow the ${empty} empty plot${empty > 1 ? 's' : ''} (tap one in the meadow)` : ': replant with richer flowers, or add plots'}.`
    : 'Your flowers give more than your bees can carry: build another hive.';
  return `${advice}${fx.kinds > 1 ? ` Flower variety bonus: +${Math.round((fx.bonus - 1) * 100)}%.` : ''}<br><span class="small">Nectar on offer ${fx.S.toFixed(2)} lb/s · bees can carry ${fx.D.toFixed(2)} lb/s</span>`;
}

const SEASON_ICON = { spring: '🌱', summer: '☀️', autumn: '🍂', winter: '❄' };
function meadowTab() {
  const m = ui.meadow;
  const M = s.meadows[m];
  const se = S.seasonOf(s.t).id;
  let h = '';
  if (ui.sow != null && ui.sow < M.plots.length) {
    const cur = M.plots[ui.sow];
    h += `<div class="card sow"><div class="row"><b>${cur ? `Replant plot ${ui.sow + 1} (now ${FLOWERS[cur.f].name})` : `Sow plot ${ui.sow + 1}`}</b><div class="sp"></div>${btn('cancelSow', 'Close', { cls: 'mini' })}</div>`;
    for (const f of FLOWER_IDS) {
      const F = FLOWERS[f];
      if (!S.canGrow(f, m)) continue;
      const ready = S.flowerReady(s, f);
      h += `<div class="row flower"><i class="dot" style="background:${F.color};border-color:${F.center}"></i><div><b>${F.name}</b>
        <div class="small muted">${F.seasons.map((x) => SEASON_ICON[x]).join('')} ${coins(S.honeyPrice(s, f))}/lb · ${(F.rate * S.soilMult(s)).toFixed(2)} lb/s nectar${F.seasons.includes(se) ? ' · <b>in bloom</b>' : ''}</div></div><div class="sp"></div>
        ${ready ? btn('sow', `Sow ${cost(F.cost)}`, { a: f, dis: s.money < F.cost || cur?.f === f }) : F.seed ? btn('seeds', `Seeds ${cost(F.seed)}`, { a: f, dis: s.money < F.seed }) : '<span class="muted small">Locked</span>'}</div>`;
    }
    h += '</div>';
  }
  const rp = S.bestReplant(s, m);
  if (rp && ui.sow == null) {
    const F = FLOWERS[rp.to];
    h += `<div class="card goalpick"><div class="row"><div><b>💡 ${rp.from ? `Replant plot ${rp.i + 1}: ${FLOWERS[rp.from].name} → ${F.name}` : `Sow plot ${rp.i + 1} with ${F.name}`}</b><div class="small muted">${rp.from ? `About ${rp.gain >= 10 ? Math.round(rp.gain) : rp.gain.toFixed(1)}× the honey value over a year. ` : ''}${F.seed && !s.stock.seeds?.[rp.to] ? `Includes seeds (${coins(F.seed)}, bought once).` : ''}${rp.now ? '' : ` Save ${coins(rp.cost - s.money)} more.`}</div></div><div class="sp"></div>${btn('replant', cost(rp.cost), { cls: 'gold', dis: !rp.now })}</div></div>`;
  }
  const fx = S.forage(s)[m];
  h += `<div class="row head"><span><b>${MEADOWS[m].name}</b>: ${M.plots.filter(Boolean).length}/${M.plots.length} plots sown</span><div class="sp"></div>
    ${M.plots.length < MEADOWS[m].maxPlots ? btn('addPlot', `+ Plot ${cost(S.plotCost(s, m))}`, { dis: s.money < S.plotCost(s, m) }) : ''}</div>
    <p class="hint">Tap a plot in the meadow (or here) to sow or replant. Each extra kind of flower in bloom adds 15% nectar (now +${Math.round(((fx?.bonus || 1) - 1) * 100)}%).</p><div class="plots">`;
  M.plots.forEach((p, i) => {
    const F = p && FLOWERS[p.f];
    h += `<button data-act="plot" data-a="${i}" class="plot ${ui.sow === i ? 'on' : ''}">${F ? `<i class="dot" style="background:${F.color};border-color:${F.center}"></i>${F.name}<small>${F.seasons.map((x) => SEASON_ICON[x]).join('')}${F.seasons.includes(se) ? ' blooming' : ''}</small>` : '<span class="muted">Empty: sow</span>'}</button>`;
  });
  h += '</div><h3>Meadows</h3>';
  for (const id of MEADOW_IDS) {
    const D = MEADOWS[id];
    const own = !!s.meadows[id];
    const prev = MEADOW_IDS[MEADOW_IDS.indexOf(id) - 1];
    const flowers = D.all ? 'every flower' : FLOWER_IDS.filter((f) => FLOWERS[f].meadows.includes(id) && (id === 'home' || !FLOWERS[f].meadows.includes('home'))).map((f) => FLOWERS[f].name).join(', ');
    if (D.afterWarrant && !own && s.goal < GOALS.length) { h += `<div class="row card done"><div><b>${D.name}</b><div class="small muted">Opens after the royal warrant (the last goal). Grows every flower.</div></div></div>`; continue; }
    h += `<div class="row card"><div><b>${D.name}</b><div class="small muted">${D.plots}-${D.maxPlots} plots, ${D.hives} hives${id !== 'home' ? ` · grows ${flowers}` : ''}</div></div><div class="sp"></div>
      ${own ? (id === ui.meadow ? '<span class="muted small">Here</span>' : btn('meadow', 'Go', { a: id })) : btn('buyMeadow', `Open ${cost(D.cost)}`, { a: id, dis: s.money < D.cost || !s.meadows[prev] })}</div>`;
  }
  return h;
}

function orderName(o) {
  if (o.item === 'honey') return `${lb(o.n)} of ${FLOWERS[o.f].honey.toLowerCase()}`;
  const P = PRODUCTS[o.item];
  return `${o.n} ${o.n === 1 ? P.name.toLowerCase() : P.plural}${o.f ? ` (${FLOWERS[o.f].name.toLowerCase()})` : ''}`;
}

const SEASON_NOTE = { winter: 'Winter market: honey fetches 35% more, candles 60% more.', summer: 'Summer glut: bulk honey sells 10% under its usual price.', autumn: 'Autumn: candles and cakes are in demand.' };

function craftButtons(f, v) {
  return Object.entries(PRODUCTS).filter(([, P]) => P.perHoney && S.lvl(s, P.unlock))
    .map(([p, P]) => btn('craft', `${P.emoji} ${P.short} ×${P.honey >= 2 ? 3 : 10} <small>${coins(S.productPrice(s, p, f))} ea</small>`, { a: p, b: f, n: P.honey >= 2 ? 3 : 10, dis: v < P.honey || s.stock.wax < P.wax, cls: p === 'jar' && S.currentGoal(s)?.id === 'g5' ? 'mini gold' : 'mini' })).join('');
}

function stallTab() {
  const st = s.stock;
  const se = S.seasonOf(s.t).id;
  let h = '';
  if (s.orders.length) {
    h += '<h3 style="margin-top:2px">Orders</h3>';
    for (const o of s.orders) {
      const have = S.orderHave(s, o);
      const ready = have >= o.n - 1e-9;
      h += `<div class="card order ${o.royal ? 'royal' : ''} ${ready ? 'ready' : ''}"><div class="row"><div>${o.royal ? '<span class="tag q">👑 Royal commission</span> ' : ''}<b>${o.who[0].toUpperCase() + o.who.slice(1)}</b> wants ${orderName(o)}
        <div class="small muted">Pays ${coins(S.orderPay(s, o))} (${(o.mult || 2).toFixed(1)}× the stall price) · ${dur(o.until - s.t)} left · you have ${o.item === 'honey' ? lb(have) : fmt(have)}</div></div><div class="sp"></div>
        ${btn('fill', ready ? `Fill ${cost(S.orderPay(s, o))}` : 'Not yet', { a: o.id, dis: !ready, cls: ready ? 'gold' : '' })}</div></div>`;
    }
    h += '<p class="hint">Selling everything keeps back what open orders need.</p>';
  }
  h += `<div class="row head"><b>Market stall</b><div class="sp"></div>${btn('sellAll', 'Sell everything', { cls: 'gold' })}</div>`;
  if (SEASON_NOTE[se]) h += `<p class="hint">${SEASON_NOTE[se]}</p>`;
  const honey = Object.entries(st.honey).filter(([, v]) => v > 0.01).sort((a, b) => FLOWERS[b[0]].price - FLOWERS[a[0]].price);
  const made = S.goods(s);
  if (!honey.length && st.wax < 0.01 && !made.length) h += `<p class="hint">${s.stats.harvested > 0 && ['autumn', 'winter'].includes(se) ? 'Nothing to sell. From autumn the bees keep a winter reserve in each hive (you can lower it in the Hives tab). Spring brings new honey.' : 'Nothing to sell yet. Harvest a hive first: tap it in the meadow.'}</p>`;
  for (const [f, v] of honey) {
    h += `<div class="card"><div class="row"><i class="dot" style="background:${FLOWERS[f].color};border-color:${FLOWERS[f].center}"></i><div><b>${FLOWERS[f].honey}</b><div class="small muted">${lb(v)} · ${coins(S.honeyPrice(s, f))}/lb</div></div><div class="sp"></div>
      ${S.sellableHoney(s, f) > 0.01 ? btn('sellHoney', `Sell ${cost(S.sellableHoney(s, f) * S.honeyPrice(s, f))}${S.sellableHoney(s, f) < v - 0.01 ? ' (rest for orders)' : ''}`, { a: f }) : '<span class="small muted">Kept for an order</span>'}</div>${craftButtons(f, v) ? `<div class="row btns wrap">${craftButtons(f, v)}</div>` : ''}</div>`;
  }
  if (st.wax > 0.01) {
    const wb = Object.entries(PRODUCTS).filter(([, P]) => !P.perHoney && S.lvl(s, P.unlock))
      .map(([p, P]) => btn('craft', `${P.emoji} ${P.short} ×5 <small>${coins(S.productPrice(s, p, null))} ea</small>`, { a: p, b: '-', n: 5, dis: st.wax < P.wax, cls: 'mini' })).join('');
    h += `<div class="card"><div class="row"><span>🟨</span><div><b>Beeswax</b><div class="small muted">${lb(st.wax)} · ${coins(WAX_PRICE * S.signMult(s))}/lb</div></div><div class="sp"></div>
    ${btn('sellWax', `Sell ${cost(st.wax * WAX_PRICE * S.signMult(s))}`)}</div>${wb ? `<div class="row btns wrap">${wb}</div>` : ''}</div>`;
  }
  if (made.length) {
    const v = S.productsValue(s);
    const list = made.map(([p, f, n]) => `${fmt(n)} ${PRODUCTS[p].emoji}${f ? ` ${FLOWERS[f].name.toLowerCase()}` : ''}`).join(', ');
    h += `<div class="row card"><span>🧺</span><div><b>On the stall</b><div class="small muted">${list}</div></div><div class="sp"></div>${v > 0.01 ? btn('sellProducts', `Sell ${cost(v)}`) : '<span class="small muted">Kept for orders</span>'}</div>`;
  }
  h += '<h3>Making</h3>';
  const any = Object.values(PRODUCTS).some((P) => S.lvl(s, P.unlock));
  if (!any) h += '<p class="hint">Buy <b>Jar labels</b> in the shop to bottle honey at 1.8× the bulk price.</p>';
  else {
    h += `<p class="hint">${Object.entries(PRODUCTS).filter(([, P]) => S.lvl(s, P.unlock)).map(([, P]) => `${P.emoji} ${P.name}: ${(P.time / ((P.line || 'bench') === 'bench' ? S.benchRate(s) : 1)).toFixed(1)}s`).join(' · ')}${S.lvl(s, 'apprentice') ? '. The apprentice keeps every line busy' : ''}${se === 'winter' ? '. Long winter evenings: the bench works 50% faster' : ''}.</p>`;
    for (const [line, L] of Object.entries(LINES)) {
      if (line !== 'bench' && !Object.values(PRODUCTS).some((P) => P.line === line && S.lvl(s, P.unlock))) continue;
      const jobs = s.bench.filter((j) => S.lineOf(j) === line);
      const busy = jobs.slice(0, L.cap);
      if (!busy.length) { h += `<p class="muted small">${L.name}: idle.</p>`; continue; }
      const P = PRODUCTS[busy[0].p];
      const frac = busy.reduce((a, j) => a + (1 - j.left / PRODUCTS[j.p].time), 0) / busy.length;
      h += `<div class="bar"><i style="width:${(100 * frac).toFixed(0)}%"></i><span>${L.name}: ${busy.length > 1 ? `${busy.length} × ` : ''}${P.emoji} ${P.name}${busy[0].f ? ` (${FLOWERS[busy[0].f].name})` : ''}${jobs.length > busy.length ? ` · ${jobs.length - busy.length} waiting` : ''}</span></div>${jobs.length > busy.length ? `<div class="row">${btn('clearLine', `Cancel ${jobs.length - busy.length} waiting`, { a: line, cls: 'mini' })}</div>` : ''}`;
    }
  }
  return h;
}

function shopTab() {
  let h = '';
  for (const [cat, title] of [['hives', 'Hives'], ['meadow', 'Meadow'], ['market', 'Market']]) {
    h += `<h3>${title}</h3>`;
    for (const [id, u] of Object.entries(UPGRADES)) {
      if (u.cat !== cat) continue;
      const l = S.lvl(s, id);
      const done = l >= u.max;
      const c = S.upgradeCost(id, l);
      const forGoal = !done && id === 'yard' && S.currentGoal(s)?.id === 'g8';
      h += `<div class="row card ${done ? 'done' : ''}${forGoal ? ' goalpick' : ''}"><div><b>${u.name}</b>${forGoal ? ' <span class="tag q">🎯 for your goal</span>' : ''}${u.max > 1 ? ` <span class="muted small">${l}/${u.max}</span>` : ''}<div class="small muted">${u.blurb}</div></div><div class="sp"></div>
        ${done ? '<span class="muted small">Owned</span>' : btn('upgrade', cost(c), { a: id, dis: s.money < c })}</div>`;
    }
  }
  return h;
}

function yardTab() {
  const yard = S.lvl(s, 'yard');
  let h = yard ? '<p class="hint">Raise one queen at a time, then give her to a hive. A replaced queen comes back to the yard.</p>'
    : s.yard.queens.length ? '<p class="hint">Your heritage queen arrived with the new apiary: give her to a hive. Buy the <b>Queen-rearing yard</b> in the shop to raise more.</p>'
      : '<p class="hint">Buy the <b>Queen-rearing yard</b> in the shop to raise more queens of any breed you have unlocked.</p>';
  if (s.yard.rearing) {
    const r = s.yard.rearing;
    h += `<div class="bar"><i style="width:${(100 * (1 - r.left / r.total)).toFixed(0)}%"></i><span>Raising a ${STRAINS[r.strain].name}: ${Math.ceil(r.left)}s left</span></div>`;
  }
  const row = (id, Q) => (S.canRear(s, id)
    ? `<div class="row card"><div><b>${Q.heritage ? '🧬' : '👑'} ${Q.name}</b><div class="small muted">${Q.blurb} · raised in ${dur(Q.time)}</div></div><div class="sp"></div>${yard ? btn('rear', S.queenCost(s, id) ? `Raise ${cost(S.queenCost(s, id))}` : 'Raise free', { a: id, dis: !!s.yard.rearing || s.money < S.queenCost(s, id), cls: S.queenCost(s, id) ? '' : 'gold' }) : ''}</div>`
    : `<div class="row card done"><div><b>🔒 ${Q.name}</b><div class="small muted">${Q.blurb}. Unlock for good: ${BREED_UNLOCKS[id].text.toLowerCase()}.</div></div></div>`);
  if (s.yard.queens.length) {
    h += '<h3>Ready queens</h3>';
    const noQueen = s.hives.filter((x) => !x.queen).length;
    if (s.yard.queens.length > noQueen) h += `<p class="small muted">${noQueen ? `Only ${noQueen} hive${noQueen === 1 ? ' is' : 's are'} without a queen` : 'Every hive already has a queen'}. The rest wait here until you build more hives, or you can swap one in (the old queen comes back to the yard).</p>`;
    s.yard.queens.forEach((q, i) => {
      const targets = s.hives.filter((x) => x.queen !== q);
      const many = Object.keys(s.meadows).length > 1;
      h += `<div class="card"><b>${STRAINS[q].heritage ? '🧬' : '👑'} ${STRAINS[q].name}</b> <span class="small muted">${STRAINS[q].blurb.toLowerCase()}. Install in:</span><div class="row btns wrap">${targets.map((x) => btn('install', `Hive ${x.id}${many ? ` · ${MEADOWS[x.meadow].name.split(' ')[0]}` : ''}${x.queen ? ` (${STRAINS[x.queen].label})` : ''}`, { a: i, b: x.id, cls: 'mini' })).join('')}</div></div>`;
    });
  }
  if (yard) for (const [id, Q] of Object.entries(STRAINS)) if (!Q.heritage) h += row(id, Q);
  h += '<h3>Heritage breeds</h3><p class="small muted">Unlocked across runs and kept for good. Each new apiary starts with a free queen of your strongest unlocked breed.</p>';
  for (const [id, Q] of Object.entries(STRAINS)) if (Q.heritage) h += row(id, Q);
  return h;
}

/** Goal hints that follow what you already have: the next step, and how long a purchase takes at your rate. */
function goalHint(gl) {
  const wait = (c) => { const r = ui.rate || 0; const left = c - s.money; return left <= 0 ? 'you can afford it now' : r > 1 ? `about ${dur((left / r) * 60)} at your rate${left / r > 30 ? '. To earn faster: follow the 💡 replant tip in the Meadow tab, bottle jars, add supers' : ''}` : null; };
  if (gl.id === 'g5' && S.lvl(s, 'labels')) return 'Stall tab: tap 🍯 Jars under any honey';
  if (gl.id === 'g8') {
    if (!S.lvl(s, 'yard')) return `save up: Queen-rearing yard in the Shop, ${coins(Math.min(s.money, UPGRADES.yard.cost))} of ${coins(UPGRADES.yard.cost)}${wait(UPGRADES.yard.cost) ? `, ${wait(UPGRADES.yard.cost)}` : ''}; then the first queen is free`;
    return s.yard.rearing ? 'your queen is being raised in the Queens tab' : s.yard.queens.length ? 'Queens tab: give her to a hive' : 'Queens tab: raise a queen, the first is free';
  }
  if (gl.id === 'g9' && !s.meadows.hill) return `save up: Meadow tab, ${coins(Math.min(s.money, MEADOWS.hill.cost))} of ${coins(MEADOWS.hill.cost)}${wait(MEADOWS.hill.cost) ? `, ${wait(MEADOWS.hill.cost)}` : ''}`;
  return s.runs ? null : gl.hint;
}

/** The warrant goal names its real target, which rises with royal favour. */
function goalText(gl) {
  return gl.id === 'g20' && s.favour ? `Earn ${fmt(S.warrantNeed(s))} coins: a royal warrant (it rises with favour)` : gl.text;
}

function goalsTab() {
  let h = '';
  if (s.goal >= GOALS.length) {
    const g = S.favourGain(s);
    const next = Math.ceil(S.nextFavourAt(s));
    h += `<div class="card order ready"><div class="row"><div><b>👑 Sell the apiary</b><div class="small muted">Start again with one hive and keep <b>+${g} royal favour</b> for good: prices ×${(1 + (s.favour || 0) * 0.1).toFixed(1)} → ×${(1 + ((s.favour || 0) + g) * 0.1).toFixed(1)}. Meadows, hives, upgrades, money and warrant stars stay behind. The next point needs ${coins(next)} earned this run; stars and the Royal Garden only pay if you stay a while.</div></div><div class="sp"></div>${btn('prestige', `Sell for +${g} 👑`, { cls: 'gold', dis: !g })}</div></div>`;
  }
  h += '<h3>Goals</h3><ol class="goals">';
  GOALS.forEach((gl, i) => { h += `<li class="${i < s.goal ? 'done' : i === s.goal ? 'now' : ''}">${i < s.goal ? '✔ ' : ''}${esc(goalText(gl))}</li>`; });
  h += `</ol><h3>Achievements ${Object.keys(s.ach).length}/${ACHIEVEMENTS.length}</h3><div class="achs">`;
  for (const a of ACHIEVEMENTS) h += `<div class="ach ${s.ach[a.id] != null ? 'got' : ''}"><b>${s.ach[a.id] != null ? '🏆' : '🔒'} ${a.name}</b><span>${a.blurb}</span></div>`;
  const st = s.stats;
  h += `</div><h3>Records</h3><p class="small">Honey harvested ${lb(st.harvested)} · coins earned ${coins(st.earned)} · ${Object.values(PRODUCTS).map((P) => `${fmt(st[P.stat] || 0)} ${P.plural}`).join(', ')} · ${st.goodWinters || 0} good winters · ${Object.keys(st.kinds).length}/${FLOWER_IDS.length} honeys · played ${dur(s.t)} of game time</p>
    ${s.favour || s.runs ? `<p class="small">👑 Royal favour ${s.favour} (prices +${Math.round(s.favour * 10)}%, flowers +${Math.round(s.favour * 5)}%) · apiaries sold ${s.runs || 0} · coins earned in all ${coins((s.life?.earned || 0) + st.earned)}${s.life?.bestRun ? ` · fastest warrant ${dur(s.life.bestRun)}` : ''}${s.life?.royal ? ` · royal commissions ${s.life.royal}` : ''}</p>` : ''}
    <p class="small muted">Keys: Space pauses, M mutes, H harvests all, S sells everything. Saves in this browser.</p>${btn('reset', 'Start a new apiary', { cls: 'mini red' })}`;
  return h;
}

const TABS = [['hives', 'Hives'], ['meadow', 'Meadow'], ['stall', 'Stall'], ['shop', 'Shop'], ['yard', 'Queens'], ['goals', 'Goals']];
const shapeOf = (x) => x.replace(/[\d.,]+/g, '#').replace(/[KMBT]?¢/g, '¢');
function renderPanel(force, hold = false) {
  if (!s) return;
  if (ui.pointerDown && !force) return;
  const t = TABS.filter(([id]) => id !== 'yard' || S.lvl(s, 'yard') || s.yard.queens.length || s.runs).map(([id, label]) => `<button data-act="tab" data-a="${id}" class="${ui.tab === id ? 'on' : ''}">${label}${id === 'hives' && (S.hivesIn(s, ui.meadow).some((h) => h.mites || h.starving) || s.hives.some((h) => S.winterShort(s, h) > 0.05)) ? ' !' : ''}${id === 'yard' && s.yard.queens.length ? ' •' : ''}${id === 'meadow' && ui.tab !== 'meadow' && S.bestReplant(s, ui.meadow)?.now ? ' 💡' : ''}${id === 'stall' && s.orders.length ? ` <span class="badge${s.orders.some((o) => S.orderHave(s, o) >= o.n - 1e-9) ? ' ready' : ''}">${s.orders.length}</span>` : ''}</button>`).join('');
  if (tabs.innerHTML !== t) tabs.innerHTML = t;
  const body = { hives: hivesTab, meadow: meadowTab, stall: stallTab, shop: shopTab, yard: yardTab, goals: goalsTab }[ui.tab]();
  if (body !== ui.panelHtml) {
    // While the layout is held (mouse resting on the panel, or just after a touch tap), apply only
    // updates that change numbers in place; ones that add, remove or reword rows wait for the hold to end.
    if (hold && !force && shapeOf(body) !== shapeOf(ui.panelHtml || '')) return;
    const y = panel.scrollTop;
    // Only rows moving on their own (not in answer to the player's tap) arm the double-tap guard.
    if (!force && shapeOf(body) !== shapeOf(ui.panelHtml || '')) ui.reflowAt = performance.now();
    panel.innerHTML = body;
    panel.scrollTop = y;
    ui.panelHtml = body;
  }
  ui.dirty = false;
}

// ---------- input ----------
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  // A quick second tap right after rows moved would land on whatever slid under the finger: ignore it.
  if (e.pointerType === 'touch' && panel.contains(b) && performance.now() - (ui.reflowAt || 0) < 350) return;
  act(b.dataset.act, b.dataset.a, b.dataset.b, b);
  renderPanel(true);
});
panel.addEventListener('pointerdown', (e) => {
  ui.pointerDown = true;
  // On touch there is no hover: after each tap, hold the layout still for a few seconds so the next tap lands where the finger expects.
  if (e.pointerType !== 'mouse') ui.touchHold = performance.now() + 3000;
});
// While a mouse rests on the panel, refresh it rarely so buttons don't move under the cursor.
$('#side').addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') ui.hover = true; });
$('#side').addEventListener('pointerleave', () => { ui.hover = false; ui.dirty = true; });
window.addEventListener('pointerup', () => { setTimeout(() => { ui.pointerDown = false; }, 50); });
window.addEventListener('pointercancel', () => { ui.pointerDown = false; });

canvas.addEventListener('pointerdown', (e) => {
  if (!s || !L) return;
  const r = canvas.getBoundingClientRect();
  const k = Math.min(r.width / W, r.height / H);
  const ox = (r.width - W * k) / 2;
  const oy = r.height - H * k;
  const x = (e.clientX - r.left - ox) / k;
  const y = (e.clientY - r.top - oy) / k;
  const hit = hitTest(s, ui.meadow, L, ui, x, y);
  if (!hit) return;
  if (hit.kind === 'swarm') act('swarm');
  if (hit.kind === 'plot') { act('plot', hit.i); }
  if (hit.kind === 'hive') {
    const h = s.hives.find((x2) => x2.id === hit.id);
    ui.sel = hit.id;
    if (ui.tab !== 'hives') ui.tab = 'hives';
    if (S.hiveHoney(h) >= 0.05) act('harvest', hit.id);
    else { ui.dirty = true; toast(`Hive ${hit.id}: ${fmt(h.pop)} bees, still filling.`); }
  }
  renderPanel(true);
});

document.addEventListener('keydown', (e) => {
  if (!s || e.target.closest('input,textarea')) return;
  if (e.key === ' ') { e.preventDefault(); act('pause'); }
  else if (e.key === 'm' || e.key === 'M') act('mute');
  else if (e.key === 'h' || e.key === 'H') act('harvestAll');
  else if (e.key === 's' || e.key === 'S') act('sellAll');
});

$('#start').addEventListener('click', startNew);
$('#continue').addEventListener('click', () => { $('#title').classList.add('hidden'); });
$('#offline-ok').addEventListener('click', () => $('#offline').classList.add('hidden'));
$('#paused').addEventListener('click', () => act('pause'));

// ---------- loop ----------
let last = performance.now();
let acc = 0;
let saveT = 0;
let panelT = 0;
function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (s && !paused && $('#title').classList.contains('hidden')) {
    if (dt > 5) {
      // The tab was asleep: count it like time away.
      catchUp(dt, dt > 60);
      dt = 0;
    }
    acc += Math.min(dt, 1);
    while (acc >= 0.25) {
      notes(S.step(s, 0.25));
      acc -= 0.25;
    }
    saveT += dt;
    if (saveT > 5) {
      save();
      saveT = 0;
      ui.earnHist = (ui.earnHist || []).concat({ t: s.t, e: s.stats.earned }).slice(-13);
    }
  }
  if (s) {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(r.width * dpr) || canvas.height !== Math.round(r.height * dpr)) fitCanvas();
    const k = Math.min(canvas.width / W, canvas.height / H);
    g.setTransform(1, 0, 0, 1, 0, 0);
    // The scene sits on the bottom edge; any space above it is more sky.
    g.fillStyle = ui.skyTop || '#bfe3f2';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.setTransform(k, 0, 0, k, (canvas.width - W * k) / 2, canvas.height - H * k);
    if (!s.meadows[ui.meadow]) ui.meadow = 'home';
    L = draw(g, s, ui.meadow, ui, now);
    panelT += dt;
    const nowMs = performance.now();
    const hold = ui.hover || nowMs < (ui.touchHold || 0);
    if (ui.dirty || panelT > 0.4) {
      // Full redraws every 0.4 s, or every 2.5 s while the layout is held; numbers-only updates every 0.4 s regardless.
      const full = !hold || ui.dirty || panelT > 2.5;
      if (full || nowMs - (ui.softAt || 0) > 400) { updateTop(); renderPanel(false, !full); ui.softAt = nowMs; }
      if (full) panelT = 0;
    }
  }
  requestAnimationFrame(frame);
}

// ---------- boot ----------
if (s) {
  paused = !!s.paused;
  if (paused) { $('#paused').classList.remove('hidden'); $('#pauseBtn').textContent = '▶'; }
  else catchUp((Date.now() - (s.lastSeen || Date.now())) / 1000, true);
  $('#title').classList.add('hidden');
  save();
} else showTitle();
fitCanvas();
updateTop();
requestAnimationFrame(frame);
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

// Debug and test handle.
window.__bee = {
  get s() { return s; }, S, act, ui, save, fmt,
  /** Screen point of a hive (for automated play). */
  hivePoint(id) {
    const r = canvas.getBoundingClientRect();
    const h = L?.hives.find((x) => x.id === id);
    if (!h) return null;
    const k = Math.min(r.width / W, r.height / H);
    return { x: r.left + (r.width - W * k) / 2 + h.x * k, y: r.top + (r.height - H * k) + (h.y + 10) * k };
  },
};
