// Beekeeper simulation. Pure functions over a plain JSON state, so it can be saved,
// tested in Node and driven by the balance bot (tools/arc.mjs).
import {
  ACHIEVEMENTS, BEE, CUSTOMERS, ORDERS, DEFAULT_RESERVE, FLOWERS, FLOWER_IDS, GOALS, HIVE, MEADOWS, MEADOW_IDS, OFFLINE_CAP_H,
  PRODUCTS, SAVE_VERSION, SYRUP, SEASONS, SEASON_LEN, STRAINS, UPGRADES, WAX_PER_LB, WAX_PRICE, YEAR_LEN,
} from './data.js';

// ---------- random ----------
export function rand(s) {
  let t = (s.seed = (s.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---------- new game and saves ----------
function newMeadow(id) {
  return { plots: Array.from({ length: MEADOWS[id].plots }, () => null) };
}

export function newHive(id, meadow, pop = BEE.startPop) {
  return { id, meadow, pop, honey: {}, feed: SYRUP.starter, supers: 0, queen: null, mites: false, reserve: DEFAULT_RESERVE, starving: false };
}

export function newGame(seed = (Math.random() * 2 ** 31) | 0, now = Date.now()) {
  const s = {
    v: SAVE_VERSION, seed, t: 0, money: 20, lastSeen: now,
    meadows: { home: newMeadow('home') },
    hives: [newHive(1, 'home')], nextHive: 2,
    stock: { honey: {}, wax: 0, jars: {}, candles: 0, mead: {} },
    bench: [], benchT: 0,
    up: {},
    yard: { queens: [], rearing: null },
    events: { next: 200, active: [] },
    stats: { harvested: 0, earned: 0, sown: 0, jars: 0, candles: 0, mead: 0, winters: 0, rains: 0, swarms: 0, queens: 0, royal: 0, kinds: {}, sold: 0 },
    winterOk: true,
    ach: {}, goal: 0, swarm: null, log: [],
    orders: [], nextOrder: ORDERS.first,
  };
  s.meadows.home.plots[0] = { f: 'dandelion' };
  s.meadows.home.plots[1] = { f: 'clover' };
  s.stats.sown = 2;
  return s;
}

/** Load any older save shape; unknown fields are kept, missing ones filled in. */
export function migrate(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.hives)) return null;
  const base = newGame(raw.seed ?? 1, raw.lastSeen ?? Date.now());
  const s = { ...base, ...raw };
  s.stock = { ...base.stock, ...(raw.stock || {}) };
  s.stats = { ...base.stats, ...(raw.stats || {}) };
  s.events = { ...base.events, ...(raw.events || {}) };
  s.yard = { ...base.yard, ...(raw.yard || {}) };
  s.up = { ...(raw.up || {}) };
  s.ach = { ...(raw.ach || {}) };
  s.meadows = raw.meadows && raw.meadows.home ? raw.meadows : base.meadows;
  s.orders = Array.isArray(raw.orders) ? raw.orders : [];
  s.nextOrder = raw.nextOrder ?? s.t + ORDERS.first;
  s.hives = raw.hives.map((h) => ({ ...newHive(h.id, h.meadow || 'home'), ...h }));
  s.v = SAVE_VERSION;
  return s;
}

// ---------- derived values ----------
export function seasonOf(t) {
  const y = t % YEAR_LEN;
  const i = Math.floor(y / SEASON_LEN);
  return { id: SEASONS[i], i, frac: (y % SEASON_LEN) / SEASON_LEN, year: Math.floor(t / YEAR_LEN) + 1 };
}

export const lvl = (s, id) => s.up[id] || 0;
export const signMult = (s) => 1.15 ** lvl(s, 'sign');
export const soilMult = (s) => 1.25 ** lvl(s, 'soil');
export const benchSpeed = (s) => 1.6 ** lvl(s, 'bench');
export const hiveCap = (h) => HIVE.baseStore + HIVE.superStore * h.supers;
export const hiveHoney = (h) => Object.values(h.honey).reduce((a, b) => a + b, 0);
export const popCap = (h) => BEE.baseCap * (h.queen ? STRAINS[h.queen].cap || 1 : 1);
export const forageMult = (h) => (h.queen ? STRAINS[h.queen].forage || 1 : 1);
export const winterMult = (s, h) => (h.queen ? STRAINS[h.queen].winter || 1 : 1) * (lvl(s, 'wraps') ? 0.7 : 1);
export const totalBees = (s) => s.hives.reduce((a, h) => a + h.pop, 0);
export const hivesIn = (s, m) => s.hives.filter((h) => h.meadow === m);

export function hiveCost(s) {
  return Math.round(60 * 1.62 ** (s.hives.length - 1));
}
export function superCost(h) {
  return Math.round(40 * 2.1 ** h.supers);
}
export function plotCost(s, m) {
  const extra = s.meadows[m].plots.length - MEADOWS[m].plots;
  const tier = { home: 1, hill: 40, orchard: 400, river: 4000 }[m];
  return Math.round(150 * tier * 2.4 ** extra);
}
export function upgradeCost(id, level) {
  const u = UPGRADES[id];
  return Math.round(u.cost * (u.growth || 1) ** level);
}

/** Can a flower be sown yet? Seeds for the first few are bought once; meadow flowers need their meadow. */
export function flowerReady(s, f) {
  const F = FLOWERS[f];
  if (F.seed && !s.stock.seeds?.[f]) return false;
  return F.meadows.some((m) => s.meadows[m]);
}

/** Nectar a patch gives per second right now. */
export function patchRate(s, f, season, weather) {
  const F = FLOWERS[f];
  if (!F.seasons.includes(season)) return 0;
  return F.rate * soilMult(s) * (weather.heat ? 1.4 : 1);
}

export function weatherNow(s) {
  const w = { rain: false, heat: false };
  for (const e of s.events.active) {
    if (e.kind === 'rain') w.rain = true;
    if (e.kind === 'heat') w.heat = true;
  }
  return w;
}

export const varietyBonus = (kinds) => 1 + 0.15 * Math.max(0, Math.min(kinds, 6) - 1);

/** Per-meadow forage picture: supply, demand and how full it is (for UI and bees). */
export function forage(s) {
  const season = seasonOf(s.t).id;
  const w = weatherNow(s);
  const out = {};
  for (const m of Object.keys(s.meadows)) {
    const supply = {};
    let S = 0;
    for (const p of s.meadows[m].plots) {
      if (!p) continue;
      const r = patchRate(s, p.f, season, w);
      if (r > 0) { supply[p.f] = (supply[p.f] || 0) + r; S += r; }
    }
    // Variety bonus: each extra kind of flower in bloom adds 15% nectar to the whole meadow.
    const kinds = Object.keys(supply).length;
    const bonus = varietyBonus(kinds);
    for (const k of Object.keys(supply)) supply[k] *= bonus;
    S *= bonus;
    let D = 0;
    for (const h of hivesIn(s, m)) D += w.rain ? 0 : h.pop * BEE.forage * forageMult(h);
    out[m] = { supply, S, D, got: Math.min(S, D), kinds, bonus };
  }
  return out;
}

// ---------- the clock ----------
function log(s, text) {
  s.log.unshift({ t: s.t, text });
  s.log.length = Math.min(s.log.length, 30);
}

/** Advance the game by dt seconds. Returns notable things that happened. */
export function step(s, dt) {
  const notes = [];
  const before = seasonOf(s.t);
  const season = before.id;
  const fx = forage(s);

  for (const h of s.hives) {
    const f = fx[h.meadow];
    // Foraging.
    if (f && f.D > 0 && f.got > 0) {
      const share = (h.pop * BEE.forage * forageMult(h)) / f.D;
      let honey = f.got * share * BEE.ripen * dt;
      const room = Math.max(0, hiveCap(h) - hiveHoney(h));
      honey = Math.min(honey, room);
      if (honey > 0) for (const [fl, r] of Object.entries(f.supply)) h.honey[fl] = (h.honey[fl] || 0) + (honey * r) / f.S;
    }
    // Winter: the colony eats its stores.
    const cap = popCap(h);
    if (season === 'winter') {
      let need = h.pop * BEE.eat * winterMult(s, h) * dt;
      const fed = Math.min(h.feed || 0, need);
      h.feed = (h.feed || 0) - fed;
      need -= fed;
      const have = hiveHoney(h);
      if (have >= need) {
        if (need > 0) for (const k of Object.keys(h.honey)) h.honey[k] -= (need * h.honey[k]) / have;
        h.starving = false;
        h.pop -= h.pop * BEE.winterLoss * winterMult(s, h) * dt;
      } else {
        h.honey = {};
        if (!h.starving) notes.push({ kind: 'starving', hive: h.id });
        h.starving = true;
        s.winterOk = false;
        h.pop -= h.pop * 0.012 * dt;
      }
    } else {
      h.starving = false;
      h.pop += (cap - h.pop) * BEE.grow[season] * dt;
    }
    if (h.mites && !lvl(s, 'mitetreat')) h.pop -= h.pop * 0.004 * dt;
    if (h.mites && lvl(s, 'mitetreat')) h.mites = false;
    h.pop = Math.max(BEE.minPop, Math.min(h.pop, Math.max(cap, BEE.minPop)));
    for (const k of Object.keys(h.honey)) if (h.honey[k] < 1e-6) delete h.honey[k];
  }

  // Workbench.
  if (s.bench.length) {
    let work = dt * benchSpeed(s);
    while (work > 0 && s.bench.length) {
      const job = s.bench[0];
      const used = Math.min(work, job.left);
      job.left -= used;
      work -= used;
      if (job.left <= 1e-9) {
        s.bench.shift();
        finishJob(s, job);
      }
    }
  }
  if (lvl(s, 'apprentice')) autoBench(s);

  // Queen yard.
  if (s.yard.rearing) {
    s.yard.rearing.left -= dt;
    if (s.yard.rearing.left <= 0) {
      s.yard.queens.push(s.yard.rearing.strain);
      notes.push({ kind: 'queen', strain: s.yard.rearing.strain });
      log(s, `A ${STRAINS[s.yard.rearing.strain].name.toLowerCase()} is ready to install.`);
      s.yard.rearing = null;
    }
  }

  // Events.
  s.events.active = s.events.active.filter((e) => e.until > s.t + dt);
  if (s.swarm && s.swarm.until <= s.t + dt) {
    const h = s.hives.find((x) => x.id === s.swarm.hive);
    if (h) h.pop *= 0.7;
    log(s, 'The swarm flew off. The hive it left is smaller for now.');
    s.swarm = null;
  }
  if (s.t + dt >= s.events.next) notes.push(...rollEvent(s));
  // Orders: drop expired ones, and a new customer turns up now and then.
  const nOrders = s.orders.length;
  s.orders = s.orders.filter((o) => o.until > s.t + dt);
  if (s.orders.length < nOrders) notes.push({ kind: 'orderGone' });
  if (s.t + dt >= s.nextOrder) {
    s.nextOrder = s.t + ORDERS.gapMin + rand(s) * (ORDERS.gapMax - ORDERS.gapMin);
    const o = s.orders.length < ORDERS.max && newOrder(s);
    if (o) { s.orders.push(o); notes.push({ kind: 'order', order: o }); }
  }

  // Automation.
  if (lvl(s, 'extractor')) for (const h of s.hives) if (hiveHoney(h) >= hiveCap(h) * 0.95) harvest(s, h.id);
  if (lvl(s, 'keeper')) autoSell(s);

  s.t += dt;
  const after = seasonOf(s.t);
  if (after.i !== before.i) {
    notes.push({ kind: 'season', season: after.id });
    if (after.id === 'winter') { s.winterOk = true; log(s, 'Winter. The bees cluster and live on stored honey.'); }
    if (after.id === 'spring') {
      s.stats.winters++;
      if (s.winterOk) s.stats.goodWinters = (s.stats.goodWinters || 0) + 1;
      log(s, `Spring of year ${after.year}. The flowers are back.`);
    }
  }
  notes.push(...checkAchievements(s));
  return notes;
}

function rollEvent(s) {
  const notes = [];
  const season = seasonOf(s.t).id;
  s.events.next = s.t + 90 + rand(s) * 120;
  const r = rand(s);
  const hive = s.hives[Math.floor(rand(s) * s.hives.length)];
  if (season === 'winter') {
    // Winter is quiet: only the odd cold snap, which just slows nothing (flavour).
    return notes;
  }
  if (r < 0.35) {
    const len = lvl(s, 'vane') ? 18 : 36;
    s.events.active.push({ kind: 'rain', until: s.t + len });
    s.stats.rains++;
    log(s, 'Rain shower: the bees stay home.');
    notes.push({ kind: 'rain' });
  } else if (r < 0.55 && season === 'summer') {
    s.events.active.push({ kind: 'heat', until: s.t + 40 });
    log(s, 'Warm spell: flowers give 40% more nectar.');
    notes.push({ kind: 'heat' });
  } else if (r < 0.7 && s.t > 400) {
    if (lvl(s, 'mitetreat')) { log(s, 'Mites tried a hive; your treatment stopped them.'); return notes; }
    hive.mites = true;
    log(s, `Mites in hive ${hive.id}. Treat them (Hives tab) before the colony shrinks.`);
    notes.push({ kind: 'mites', hive: hive.id });
  } else if (r < 0.85 && s.t > 400 && season !== 'spring') {
    if (lvl(s, 'traps')) { log(s, 'Wasps came sniffing; the traps caught them.'); return notes; }
    const lost = hiveHoney(hive) * 0.25;
    for (const k of Object.keys(hive.honey)) hive.honey[k] *= 0.75;
    log(s, `Wasps robbed hive ${hive.id} of ${lost.toFixed(1)} lb of honey.`);
    notes.push({ kind: 'wasps', hive: hive.id });
  } else if (season === 'spring' || season === 'summer') {
    const big = s.hives.filter((h) => h.pop > popCap(h) * 0.85);
    if (big.length && !s.swarm) {
      const h = big[Math.floor(rand(s) * big.length)];
      s.swarm = { hive: h.id, meadow: h.meadow, until: s.t + 45 };
      log(s, `Hive ${h.id} is swarming! Catch the swarm into a new hive before it flies off.`);
      notes.push({ kind: 'swarm', hive: h.id });
    }
  }
  return notes;
}

// ---------- actions (each returns true on success) ----------
export function sow(s, m, i, f) {
  const M = s.meadows[m];
  if (!M || i < 0 || i >= M.plots.length) return false;
  const F = FLOWERS[f];
  if (!F || !F.meadows.includes(m) || !flowerReady(s, f) || s.money < F.cost) return false;
  s.money -= F.cost;
  M.plots[i] = { f };
  s.stats.sown++;
  return true;
}

export function buySeeds(s, f) {
  const F = FLOWERS[f];
  if (!F.seed || s.stock.seeds?.[f] || s.money < F.seed) return false;
  s.money -= F.seed;
  s.stock.seeds = { ...(s.stock.seeds || {}), [f]: true };
  return true;
}

export function addPlot(s, m) {
  const M = s.meadows[m];
  if (!M || M.plots.length >= MEADOWS[m].maxPlots) return false;
  const c = plotCost(s, m);
  if (s.money < c) return false;
  s.money -= c;
  M.plots.push(null);
  return true;
}

export function buildHive(s, m) {
  if (!s.meadows[m] || hivesIn(s, m).length >= MEADOWS[m].hives) return false;
  const c = hiveCost(s);
  if (s.money < c) return false;
  s.money -= c;
  s.hives.push(newHive(s.nextHive++, m));
  return true;
}

export function addSuper(s, id) {
  const h = s.hives.find((x) => x.id === id);
  if (!h || h.supers >= HIVE.maxSupers) return false;
  const c = superCost(h);
  if (s.money < c) return false;
  s.money -= c;
  h.supers++;
  return true;
}

export function harvest(s, id) {
  const h = s.hives.find((x) => x.id === id);
  if (!h) return 0;
  const season = seasonOf(s.t).id;
  // Leave the winter reserve in autumn and winter; earlier, the bees can refill it in time.
  const keep = season === 'autumn' || season === 'winter' ? h.reserve : 0;
  const total = hiveHoney(h);
  const take = Math.max(0, total - keep);
  if (take < 0.05) return 0;
  for (const [k, v] of Object.entries(h.honey)) {
    const part = (v / total) * take;
    h.honey[k] = v - part;
    s.stock.honey[k] = (s.stock.honey[k] || 0) + part;
    s.stats.kinds[k] = true;
  }
  s.stock.wax += take * WAX_PER_LB * (1 + 0.25 * lvl(s, 'smoker'));
  s.stats.harvested += take;
  return take;
}

export function harvestAll(s) {
  return s.hives.reduce((a, h) => a + harvest(s, h.id), 0);
}

export function honeyPrice(s, f) {
  return FLOWERS[f].price * signMult(s);
}
export function productPrice(s, p, f) {
  const P = PRODUCTS[p];
  return (P.value ?? FLOWERS[f].price * P.mult) * signMult(s);
}

function earn(s, n) {
  s.money += n;
  s.stats.earned += n;
  if (n > 0) s.stats.sold++;
}

export function sellHoney(s, f, lb = Infinity) {
  const have = s.stock.honey[f] || 0;
  const n = Math.min(have, lb);
  if (n <= 0) return 0;
  s.stock.honey[f] = have - n;
  if (s.stock.honey[f] < 1e-6) delete s.stock.honey[f];
  const v = n * honeyPrice(s, f);
  earn(s, v);
  return v;
}

export function sellWax(s, lb = Infinity) {
  const n = Math.min(s.stock.wax, lb);
  if (n <= 0) return 0;
  s.stock.wax -= n;
  const v = n * WAX_PRICE * signMult(s);
  earn(s, v);
  return v;
}

export function sellProducts(s) {
  let v = 0;
  const h = held(s);
  for (const [f, n] of Object.entries(s.stock.jars)) { const k = Math.max(0, n - (h.jar[f] || 0)); v += k * productPrice(s, 'jar', f); s.stock.jars[f] = n - k; if (!s.stock.jars[f]) delete s.stock.jars[f]; }
  for (const [f, n] of Object.entries(s.stock.mead)) { const k = Math.max(0, n - (h.mead[f] || 0)); v += k * productPrice(s, 'mead', f); s.stock.mead[f] = n - k; if (!s.stock.mead[f]) delete s.stock.mead[f]; }
  const kc = Math.max(0, s.stock.candles - h.candle);
  v += kc * productPrice(s, 'candle');
  s.stock.candles -= kc;
  if (v > 0) earn(s, v);
  return v;
}

export function sellAll(s) {
  let v = sellProducts(s) + sellWax(s);
  const h = held(s);
  for (const f of Object.keys(s.stock.honey)) v += sellHoney(s, f, Math.max(0, s.stock.honey[f] - (h.honey[f] || 0)));
  return v;
}

/** A customer order for something the player can make: a honey they grow, or jars, candles or mead. */
export function newOrder(s) {
  const grown = new Set();
  for (const M of Object.values(s.meadows)) for (const p of M.plots) if (p) grown.add(p.f);
  const kinds = [...grown];
  if (!kinds.length) return null;
  const f = kinds[Math.floor(rand(s) * kinds.length)];
  // Size scales with what the apiary can produce in a few minutes.
  const scale = Math.max(4, s.hives.length * 6);
  const r = rand(s);
  let o;
  if (r < 0.2 && lvl(s, 'cellar')) o = { item: 'mead', f, n: Math.max(1, Math.round(scale / 8)) };
  else if (r < 0.4 && lvl(s, 'molds')) o = { item: 'candle', f: null, n: Math.max(3, Math.round(scale / 2)) };
  else if (r < 0.65 && lvl(s, 'labels')) o = { item: 'jar', f, n: Math.max(3, Math.round(scale / 1.5)) };
  else o = { item: 'honey', f, n: Math.max(3, Math.round(scale)) };
  // Customers pay a premium over the stall's price at the time you fill the order.
  o.mult = Math.round((1.6 + rand(s) * 0.8) * 10) / 10;
  o.who = CUSTOMERS[Math.floor(rand(s) * CUSTOMERS.length)];
  o.until = s.t + ORDERS.lifeMin + rand(s) * (ORDERS.lifeMax - ORDERS.lifeMin);
  o.id = (s.stats.orderIds = (s.stats.orderIds || 0) + 1);
  return o;
}

/** What an order pays right now: its premium over the current stall price. */
export function orderPay(s, o) {
  const unit = o.item === 'honey' ? honeyPrice(s, o.f) : productPrice(s, o.item, o.f);
  return Math.round(unit * o.n * (o.mult || 2) * 10) / 10;
}

/** How much of an order's item is in stock. */
export function orderHave(s, o) {
  if (o.item === 'honey') return s.stock.honey[o.f] || 0;
  if (o.item === 'jar') return s.stock.jars[o.f] || 0;
  if (o.item === 'mead') return s.stock.mead[o.f] || 0;
  return s.stock.candles;
}

export function fillOrder(s, id) {
  const i = s.orders.findIndex((o) => o.id === id);
  if (i < 0) return 0;
  const o = s.orders[i];
  if (orderHave(s, o) < o.n - 1e-9) return 0;
  if (o.item === 'honey') { s.stock.honey[o.f] -= o.n; if (s.stock.honey[o.f] < 1e-6) delete s.stock.honey[o.f]; }
  if (o.item === 'jar') { s.stock.jars[o.f] -= o.n; if (!s.stock.jars[o.f]) delete s.stock.jars[o.f]; }
  if (o.item === 'mead') { s.stock.mead[o.f] -= o.n; if (!s.stock.mead[o.f]) delete s.stock.mead[o.f]; }
  if (o.item === 'candle') s.stock.candles -= o.n;
  const pay = orderPay(s, o);
  s.orders.splice(i, 1);
  earn(s, pay);
  s.stats.orders = (s.stats.orders || 0) + 1;
  return pay;
}

/** Keep back stock that open orders need, so selling everything doesn't spoil them. */
function held(s) {
  const h = { honey: {}, jar: {}, mead: {}, candle: 0 };
  for (const o of s.orders) {
    if (o.item === 'candle') h.candle += o.n;
    else h[o.item][o.f] = (h[o.item][o.f] || 0) + o.n;
  }
  return h;
}

function autoSell(s) {
  // With an apprentice at the bench, keep some honey and wax for it to work with.
  const keepHoney = lvl(s, 'apprentice') ? 30 : 0;
  const keepWax = lvl(s, 'apprentice') && lvl(s, 'molds') ? 5 : 0;
  sellProducts(s);
  if (s.stock.wax > keepWax) sellWax(s, s.stock.wax - keepWax);
  const h = held(s);
  for (const f of Object.keys(s.stock.honey)) {
    const keep = keepHoney + (h.honey[f] || 0);
    if (s.stock.honey[f] > keep) sellHoney(s, f, s.stock.honey[f] - keep);
  }
}

/** Queue `n` of a product at the bench, taking the ingredients now. */
export function craft(s, p, f, n = 1) {
  const P = PRODUCTS[p];
  if (!P || !lvl(s, P.unlock)) return 0;
  let made = 0;
  for (let i = 0; i < n; i++) {
    if (P.honey && (s.stock.honey[f] || 0) < P.honey) break;
    if (P.wax && s.stock.wax < P.wax) break;
    if (s.money < P.cost) break;
    if (P.honey) s.stock.honey[f] -= P.honey;
    if (P.wax) s.stock.wax -= P.wax;
    s.money -= P.cost;
    s.bench.push({ p, f, left: P.time });
    made++;
  }
  if (P.honey && s.stock.honey[f] < 1e-6) delete s.stock.honey[f];
  return made;
}

function finishJob(s, job) {
  if (job.p === 'jar') { s.stock.jars[job.f] = (s.stock.jars[job.f] || 0) + 1; s.stats.jars++; }
  if (job.p === 'candle') { s.stock.candles++; s.stats.candles++; }
  if (job.p === 'mead') { s.stock.mead[job.f] = (s.stock.mead[job.f] || 0) + 1; s.stats.mead++; }
}

/** The apprentice keeps the bench busy: mead first, then candles, then jars of the dearest honey. */
function autoBench(s) {
  if (s.bench.length >= 3) return;
  const best = Object.keys(s.stock.honey).sort((a, b) => FLOWERS[b].price - FLOWERS[a].price);
  for (const f of best) if (lvl(s, 'cellar') && craft(s, 'mead', f, 1)) return;
  if (lvl(s, 'molds') && craft(s, 'candle', null, 1)) return;
  for (const f of best) if (lvl(s, 'labels') && craft(s, 'jar', f, 1)) return;
}

export function buyUpgrade(s, id) {
  const u = UPGRADES[id];
  const l = lvl(s, id);
  if (!u || l >= u.max) return false;
  const c = upgradeCost(id, l);
  if (s.money < c) return false;
  s.money -= c;
  s.up[id] = l + 1;
  return true;
}

export function buyMeadow(s, m) {
  if (s.meadows[m] || !MEADOWS[m]) return false;
  const order = MEADOW_IDS.indexOf(m);
  if (!s.meadows[MEADOW_IDS[order - 1]]) return false;
  if (s.money < MEADOWS[m].cost) return false;
  s.money -= MEADOWS[m].cost;
  s.meadows[m] = newMeadow(m);
  // A new meadow comes with a starter hive.
  s.hives.push(newHive(s.nextHive++, m));
  return true;
}

export function treatMites(s, id) {
  const h = s.hives.find((x) => x.id === id);
  const c = mitesCost(s);
  if (!h || !h.mites || s.money < c) return false;
  s.money -= c;
  h.mites = false;
  return true;
}
export function feedSyrup(s, id) {
  const h = s.hives.find((x) => x.id === id);
  const c = syrupCost(s);
  if (!h || s.money < c || (h.feed || 0) >= 60) return false;
  s.money -= c;
  h.feed = (h.feed || 0) + SYRUP.lb;
  return true;
}
export const syrupCost = (s) => Math.round(SYRUP.cost * (1 + s.hives.length * 0.2));
/** Lb of food a hive will need for the rest of this winter (or a whole winter, before it starts). */
export function winterNeed(s, h) {
  const se = seasonOf(s.t);
  const left = se.id === 'winter' ? (1 - se.frac) * SEASON_LEN : SEASON_LEN;
  return h.pop * BEE.eat * winterMult(s, h) * left;
}

export const mitesCost = (s) => Math.round(30 + 0.002 * s.stats.earned ** 0.9);

export function catchSwarm(s) {
  if (!s.swarm) return false;
  const m = s.swarm.meadow;
  const from = s.hives.find((h) => h.id === s.swarm.hive);
  if (hivesIn(s, m).length >= MEADOWS[m].hives || !from) return false;
  const half = from.pop / 2;
  from.pop -= half;
  s.hives.push(newHive(s.nextHive++, m, half));
  s.swarm = null;
  s.stats.swarms++;
  log(s, 'You caught the swarm in a new hive.');
  return true;
}

export function rearQueen(s, strain) {
  const S = STRAINS[strain];
  if (!lvl(s, 'yard') || s.yard.rearing || !S || s.money < S.cost) return false;
  s.money -= S.cost;
  s.yard.rearing = { strain, left: S.time, total: S.time };
  return true;
}

export function installQueen(s, idx, hiveId) {
  const strain = s.yard.queens[idx];
  const h = s.hives.find((x) => x.id === hiveId);
  if (!strain || !h) return false;
  s.yard.queens.splice(idx, 1);
  if (h.queen) s.yard.queens.push(h.queen); // the old queen goes back to the yard
  h.queen = strain;
  s.stats.queens++;
  if (strain === 'royal') s.stats.royal++;
  return true;
}

// ---------- goals and achievements ----------
export function goalStats(s) {
  return {
    harvested: s.stats.harvested, patches: Object.values(s.meadows).reduce((a, m) => a + m.plots.filter(Boolean).length, 0),
    hives: s.hives.length, earned: s.stats.earned, jars: s.stats.jars, winters: s.stats.goodWinters || 0,
    queens: s.stats.queens, meadows: Object.keys(s.meadows).length, kinds: Object.keys(s.stats.kinds),
    mead: s.stats.mead, bees: totalBees(s), orders: s.stats.orders || 0,
  };
}

export function currentGoal(s) {
  return GOALS[s.goal] || null;
}

const ACH_TESTS = {
  firstHarvest: (s) => s.stats.harvested > 0,
  firstSale: (s) => s.stats.earned > 0,
  sow10: (s) => s.stats.sown >= 10,
  hives3: (s) => s.hives.length >= 3,
  hives10: (s) => s.hives.length >= 10,
  hives24: (s) => s.hives.length >= 24,
  bees100k: (s) => totalBees(s) >= 1e5,
  bees1m: (s) => totalBees(s) >= 1e6,
  winter1: (s) => (s.stats.goodWinters || 0) >= 1,
  jar100: (s) => s.stats.jars >= 100,
  candle100: (s) => s.stats.candles >= 100,
  mead10: (s) => s.stats.mead >= 10,
  queen: (s) => s.stats.queens >= 1,
  royal: (s) => s.stats.royal >= 1,
  hill: (s) => !!s.meadows.hill,
  orchard: (s) => !!s.meadows.orchard,
  river: (s) => !!s.meadows.river,
  varieties6: (s) => Object.keys(s.stats.kinds).length >= 6,
  varieties12: (s) => Object.keys(s.stats.kinds).length >= FLOWER_IDS.length,
  earn10k: (s) => s.stats.earned >= 1e4,
  earn1m: (s) => s.stats.earned >= 1e6,
  earn100m: (s) => s.stats.earned >= 1e8,
  storm: (s) => s.stats.rains >= 10,
  swarm: (s) => s.stats.swarms >= 1,
  order1: (s) => (s.stats.orders || 0) >= 1,
  order25: (s) => (s.stats.orders || 0) >= 25,
  order100: (s) => (s.stats.orders || 0) >= 100,
};

export function checkAchievements(s) {
  const notes = [];
  for (const a of ACHIEVEMENTS) {
    if (!s.ach[a.id] && ACH_TESTS[a.id](s)) {
      s.ach[a.id] = s.t;
      notes.push({ kind: 'ach', id: a.id, name: a.name });
    }
  }
  const g = goalStats(s);
  while (GOALS[s.goal] && GOALS[s.goal].test(g)) {
    notes.push({ kind: 'goal', text: GOALS[s.goal].text });
    s.goal++;
  }
  return notes;
}

// ---------- offline ----------
export function offlineCapSeconds(s) {
  return (lvl(s, 'lantern') ? 16 : OFFLINE_CAP_H) * 3600;
}

/**
 * Run the time the player was away (capped) and say what happened.
 * Uses 2-second steps: plenty for the slow rates involved.
 */
export function runOffline(s, seconds) {
  const cap = offlineCapSeconds(s);
  const run = Math.max(0, Math.min(seconds, cap));
  const before = {
    money: s.money, harvested: s.stats.harvested, bees: totalBees(s), stored: s.hives.reduce((a, h) => a + hiveHoney(h), 0),
    year: seasonOf(s.t).year, jars: s.stats.jars, candles: s.stats.candles, mead: s.stats.mead,
  };
  const achs = [];
  let left = run;
  while (left > 0) {
    const dt = Math.min(2, left);
    for (const n of step(s, dt)) if (n.kind === 'ach') achs.push(n.name);
    left -= dt;
  }
  return {
    away: seconds, counted: run, capped: seconds > cap,
    earned: s.money - before.money, harvested: s.stats.harvested - before.harvested,
    stored: s.hives.reduce((a, h) => a + hiveHoney(h), 0) - before.stored,
    bees: totalBees(s) - before.bees, made: s.stats.jars - before.jars + s.stats.candles - before.candles + s.stats.mead - before.mead,
    achs,
  };
}
