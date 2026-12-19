// Beekeeper simulation. Pure functions over a plain JSON state, so it can be saved,
// tested in Node and driven by the balance bot (tools/arc.mjs).
import {
  ACHIEVEMENTS, BEE, BREED_UNLOCKS, CUSTOMERS, FAVOUR, ORDERS, ROYAL_ORDERS, STARS, DEFAULT_RESERVE, FLOWERS, FLOWER_IDS, GOALS, HIVE, MEADOWS, MEADOW_IDS, OFFLINE_CAP_H,
  HONEY_SEASON, LINES, PRODUCTS, SAVE_VERSION, SYRUP, SEASONS, SEASON_LEN, STRAINS, UPGRADES, WAX_PER_LB, WAX_PRICE, YEAR_LEN,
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
    stock: { honey: {}, wax: 0, jars: {}, candles: 0, mead: {}, comb: {}, cake: {}, polish: 0 },
    bench: [], benchT: 0,
    up: {},
    yard: { queens: [], rearing: null },
    events: { next: 200, active: [] },
    stats: { harvested: 0, earned: 0, sown: 0, jars: 0, candles: 0, mead: 0, winters: 0, rains: 0, swarms: 0, queens: 0, royal: 0, kinds: {}, sold: 0 },
    winterOk: true,
    ach: {}, goal: 0, swarm: null, log: [],
    orders: [], nextOrder: ORDERS.first,
    favour: 0, runs: 0, life: { earned: 0 }, breeds: {},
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
  s.life = { ...base.life, ...(raw.life || {}) };
  s.breeds = { ...(raw.breeds || {}) };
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
/** Warrant stars, earned after the last goal for each further 10× in coins earned. */
/** Coins to earn for the royal warrant: 250M on a first run, rising with favour so later runs don't collapse. */
export function warrantNeed(s) {
  const f = s.favour || 0;
  const k = (x) => 1 + x / 10;
  if (f <= FAVOUR.softAt) return FAVOUR.warrant * k(f) ** FAVOUR.warrantExp;
  // soft cap: past softAt favour the target grows in step with favour, not faster
  return FAVOUR.warrant * k(FAVOUR.softAt) ** FAVOUR.warrantExp * (k(f) / k(FAVOUR.softAt));
}
const starBase = (s) => STARS.first * (warrantNeed(s) / FAVOUR.warrant);
export function stars(s) {
  if (s.goal < GOALS.length || s.stats.earned < starBase(s)) return 0;
  return 1 + Math.floor(Math.log10(s.stats.earned / starBase(s)) / Math.log10(STARS.step) + 1e-9);
}
export const nextStarAt = (s) => starBase(s) * STARS.step ** stars(s);
export const favourPrice = (s) => 1 + FAVOUR.price * (s.favour || 0);
export const favourForage = (s) => 1 + FAVOUR.forage * (s.favour || 0);
export const signMult = (s) => 1.15 ** lvl(s, 'sign') * STARS.bonus ** stars(s) * favourPrice(s);

/** Free queens for a new run: the strongest unlocked heritage breed (data order is weakest to strongest). */
export function starterQueens(s) {
  const got = Object.keys(STRAINS).filter((id) => STRAINS[id].heritage && (s.breeds || {})[id]);
  if (globalThis.process?.env?.STARTER === 'all') return got;
  const best = got.sort((a, b) => queenPower(b) - queenPower(a))[0];
  return best ? [best] : [];
}
export const queenPower = (q) => (STRAINS[q].forage || 1) * (STRAINS[q].cap || 1) * (STRAINS[q].wax || 1) ** 0.2 * (1 / (STRAINS[q].winter || 1)) ** 0.3;

/** Unlock any heritage breeds whose milestone is met; returns the new ones. */
export function unlockBreeds(s) {
  s.breeds = s.breeds || {};
  const got = [];
  for (const [id, B] of Object.entries(BREED_UNLOCKS)) if (!s.breeds[id] && B.test(s)) { s.breeds[id] = true; got.push(id); }
  return got;
}
export const canRear = (s, strain) => !!STRAINS[strain] && (!STRAINS[strain].heritage || !!(s.breeds || {})[strain]);

/** Favour that selling the apiary would give now (only after the royal warrant). */
export function favourGain(s) {
  if (s.goal < GOALS.length) return 0;
  return Math.floor(favourFor(s, s.stats.earned) + 1e-9);
}
/** Favour for coins earned this run: sqrt(earned / per), but past overflowAt× the warrant target extra coins count far less (^overflowExp), so lingering after the warrant pays less. */
export function favourFor(s, earned) {
  const cap = FAVOUR.overflowAt * warrantNeed(s);
  if (earned <= cap) return Math.sqrt(earned / FAVOUR.per);
  return Math.sqrt(cap / FAVOUR.per) * (earned / cap) ** FAVOUR.overflowExp;
}
/** Coins this run needs to earn for the next point of favour. */
export function nextFavourAt(s) {
  const want = favourGain(s) + 1;
  const cap = FAVOUR.overflowAt * warrantNeed(s);
  const atCap = Math.sqrt(cap / FAVOUR.per);
  return want <= atCap ? want * want * FAVOUR.per : cap * (want / atCap) ** (1 / FAVOUR.overflowExp);
}

/** Sell the apiary: a new run that keeps favour, achievements and lifetime records. */
export function sellApiary(s, now = Date.now()) {
  const gain = favourGain(s);
  if (gain <= 0) return null;
  const n = newGame((s.seed * 31 + 7) | 0, now);
  n.favour = (s.favour || 0) + gain;
  n.runs = (s.runs || 0) + 1;
  n.ach = { ...s.ach };
  n.life = { ...s.life, earned: (s.life?.earned || 0) + s.stats.earned, bestRun: Math.min(s.life?.bestRun ?? Infinity, s.warrantAt ?? s.t) };
  n.starsSeen = 0;
  n.breeds = { ...(s.breeds || {}) };
  unlockBreeds(n);
  // The best unlocked heritage breed sends a queen to the new apiary's yard (STARTER='all' gives one of each).
  n.yard.queens = starterQueens(n);
  return n;
}
/** Can flower f grow in meadow m? The Royal Garden takes every flower. */
export const canGrow = (f, m) => !!MEADOWS[m].all || FLOWERS[f].meadows.includes(m);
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
  const tier = { home: 1, hill: 40, orchard: 400, river: 4000, royal: 40000 }[m];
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
  return F.meadows.some((m) => s.meadows[m]) || Object.keys(s.meadows).some((m) => MEADOWS[m].all);
}

/** Nectar a patch gives per second right now. */
export function patchRate(s, f, season, weather) {
  const F = FLOWERS[f];
  if (!F.seasons.includes(season)) return 0;
  return F.rate * soilMult(s) * favourForage(s) * (weather.heat ? 1.4 : 1);
}

export function weatherNow(s) {
  const w = { rain: false, heat: false, frost: false };
  for (const e of s.events.active) {
    if (e.kind === 'rain') w.rain = true;
    if (e.kind === 'heat') w.heat = true;
    if (e.kind === 'frost') w.frost = true;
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
  // Frosts bite less in the first winter, while a new keeper finds their feet.
  const frost = weatherNow(s).frost && !lvl(s, 'wraps') ? (s.t < YEAR_LEN ? 1.15 : 1.5) : 1;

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
      let need = h.pop * BEE.eat * winterMult(s, h) * frost * dt;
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

  // Production lines: the workbench does one job at a time; barrels and ovens work side by side.
  if (s.bench.length) {
    for (const [line, L] of Object.entries(LINES)) {
      const speed = line === 'bench' ? benchRate(s) : L.speed;
      if (L.cap === 1) {
        let work = dt * speed;
        while (work > 0) {
          const job = s.bench.find((j) => lineOf(j) === line);
          if (!job) break;
          const used = Math.min(work, job.left);
          job.left -= used;
          work -= used;
          if (job.left <= 1e-9) { s.bench.splice(s.bench.indexOf(job), 1); finishJob(s, job); }
        }
      } else {
        const jobs = s.bench.filter((j) => lineOf(j) === line).slice(0, L.cap);
        for (const job of jobs) {
          job.left -= dt * speed;
          if (job.left <= 1e-9) { s.bench.splice(s.bench.indexOf(job), 1); finishJob(s, job); }
        }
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
    // Winter is quiet: now and then a hard frost makes the clusters burn more food.
    if (r < 0.45) {
      s.events.active.push({ kind: 'frost', until: s.t + 45 });
      log(s, lvl(s, 'wraps') ? 'Hard frost. The winter wraps keep the hives snug.' : 'Hard frost: the bees burn 50% more food for a while.');
      notes.push({ kind: 'frost' });
    }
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
    const big = s.hives.filter((h) => h.pop > popCap(h) * 0.85 && !(h.queen && STRAINS[h.queen].noSwarm));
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
  if (!F || !canGrow(f, m) || !flowerReady(s, f) || s.money < F.cost) return false;
  s.money -= F.cost;
  M.plots[i] = { f };
  s.stats.sown++;
  return true;
}

/** Rough honey value of a patch over a year: nectar rate x price x seasons in bloom. */
export const flowerValue = (f) => FLOWERS[f].rate * FLOWERS[f].price * FLOWERS[f].seasons.length;
/**
 * The replant that raises a meadow's honey value most: its weakest plot (or an empty one) and a flower worth
 * at least twice as much. The best one affordable now, else the cheapest such step. Seeds count in the cost.
 */
export function bestReplant(s, m) {
  const M = s.meadows[m];
  if (!M || !M.plots.length) return null;
  let i = M.plots.findIndex((p) => !p);
  if (i < 0) i = M.plots.reduce((b, p, k) => (flowerValue(p.f) < flowerValue(M.plots[b].f) ? k : b), 0);
  const from = M.plots[i]?.f || null;
  const base = from ? flowerValue(from) : 0;
  const opts = FLOWER_IDS.filter((f) => canGrow(f, m) && f !== from && flowerValue(f) >= Math.max(base * 2, 0.01) && (!FLOWERS[f].seed || flowerReady(s, f) || FLOWERS[f].meadows.some((x) => s.meadows[x])))
    .map((f) => ({ f, cost: FLOWERS[f].cost + (FLOWERS[f].seed && !s.stock.seeds?.[f] ? FLOWERS[f].seed : 0), gain: base ? flowerValue(f) / base : Infinity }));
  if (!opts.length) return null;
  const now = opts.filter((o) => o.cost <= s.money).sort((a, b) => flowerValue(b.f) - flowerValue(a.f))[0];
  const pick = now || opts.sort((a, b) => a.cost - b.cost)[0];
  return { m, i, from, to: pick.f, cost: pick.cost, gain: pick.gain, now: !!now };
}
/** Buy seeds if needed and sow the suggested replant. */
export function doReplant(s, r) {
  if (!r || s.money < r.cost) return false;
  if (FLOWERS[r.to].seed && !s.stock.seeds?.[r.to] && !buySeeds(s, r.to)) return false;
  return sow(s, r.m, r.i, r.to);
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
  const keep = season === 'autumn' || season === 'winter' ? reserveOf(s, h) : 0;
  const total = hiveHoney(h);
  const take = Math.max(0, total - keep);
  if (take < 0.05) return 0;
  for (const [k, v] of Object.entries(h.honey)) {
    const part = (v / total) * take;
    h.honey[k] = v - part;
    s.stock.honey[k] = (s.stock.honey[k] || 0) + part;
    s.stats.kinds[k] = true;
  }
  s.stock.wax += take * WAX_PER_LB * (1 + 0.25 * lvl(s, 'smoker')) * (h.queen ? STRAINS[h.queen].wax || 1 : 1);
  s.stats.harvested += take;
  return take;
}

export function harvestAll(s) {
  return s.hives.reduce((a, h) => a + harvest(s, h.id), 0);
}

/** Seasonal demand at the market: honey is dear in winter, candles too. */
export function seasonPrice(s, p) {
  const se = seasonOf(s.t).id;
  const table = p === 'honey' ? HONEY_SEASON : PRODUCTS[p].season || {};
  return table[se] || 1;
}

export function honeyPrice(s, f) {
  return FLOWERS[f].price * signMult(s) * seasonPrice(s, 'honey');
}
export function productPrice(s, p, f) {
  const P = PRODUCTS[p];
  return (P.value ?? FLOWERS[f].price * P.mult) * signMult(s) * seasonPrice(s, p);
}

// Goods made at the bench live in s.stock[P.store]: an object by honey kind, or a plain count.
export function goodCount(s, p, f) {
  const P = PRODUCTS[p];
  const st = s.stock[P.store];
  return P.perHoney ? (st && st[f]) || 0 : st || 0;
}
function addGood(s, p, f, n) {
  const P = PRODUCTS[p];
  if (P.perHoney) {
    const st = (s.stock[P.store] = s.stock[P.store] || {});
    st[f] = (st[f] || 0) + n;
    if (st[f] <= 1e-9) delete st[f];
  } else s.stock[P.store] = (s.stock[P.store] || 0) + n;
}
/** Every made good in stock: [product, honey kind or null, count]. */
export function goods(s) {
  const out = [];
  for (const [p, P] of Object.entries(PRODUCTS)) {
    if (P.perHoney) for (const [f, n] of Object.entries(s.stock[P.store] || {})) { if (n > 0) out.push([p, f, n]); }
    else if (s.stock[P.store] > 0) out.push([p, null, s.stock[P.store]]);
  }
  return out;
}

function earn(s, n) {
  s.money += n;
  s.stats.earned += n;
  if (n > 0) s.stats.sold++;
}

export function sellHoney(s, f, lb = Infinity) {
  const have = Math.max(0, (s.stock.honey[f] || 0) - (held(s)[`honey:${f}`] || 0));
  const n = Math.min(have, lb);
  if (n <= 0) return 0;
  s.stock.honey[f] -= n;
  if (s.stock.honey[f] < 1e-6) delete s.stock.honey[f];
  const v = n * honeyPrice(s, f);
  earn(s, v);
  if (seasonOf(s.t).id === 'winter') s.stats.winterSale = true;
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

/** Sell made goods (all of them, or one product), keeping back what open orders need. */
export function sellProducts(s, only) {
  let v = 0;
  const h = held(s);
  for (const [p, f, n] of goods(s)) {
    if (only && p !== only) continue;
    const k = Math.max(0, n - (h[`${p}:${f}`] || 0));
    if (k <= 0) continue;
    v += k * productPrice(s, p, f);
    addGood(s, p, f, -k);
  }
  if (v > 0) earn(s, v);
  return v;
}

export function sellAll(s) {
  let v = sellProducts(s) + sellWax(s);
  const h = held(s);
  for (const f of Object.keys(s.stock.honey)) v += sellHoney(s, f);
  return v;
}

/** A customer order for something the player can make: a honey they grow, or goods from the bench. */
export function newOrder(s) {
  const grown = new Set();
  for (const M of Object.values(s.meadows)) for (const p of M.plots) if (p) grown.add(p.f);
  const kinds = [...grown];
  if (!kinds.length) return null;
  const f = kinds[Math.floor(rand(s) * kinds.length)];
  // Size scales with what the apiary can produce in a few minutes.
  // After the warrant, some orders are royal commissions: bigger, longer-lived and better paid.
  const royal = s.goal >= GOALS.length && rand(s) < ROYAL_ORDERS.chance;
  const life = royal ? ROYAL_ORDERS.life : 1;
  const scale = Math.max(4, s.hives.length * 6) * (royal ? ROYAL_ORDERS.size : 1);
  const made = Object.entries(PRODUCTS).filter(([, P]) => lvl(s, P.unlock));
  let o;
  if (made.length && rand(s) < 0.6) {
    const [p, P] = made[Math.floor(rand(s) * made.length)];
    // Roughly the same honey-equivalent effort for every product.
    const per = P.honey || P.wax * 4 || 1;
    let n = Math.max(P.honey >= 2 ? 1 : 3, Math.round(scale / (per * 1.5)));
    // Never more than the line can make in about half the order's shortest life.
    const L = LINES[P.line || 'bench'];
    const speed = (P.line || 'bench') === 'bench' ? benchSpeed(s) : L.speed;
    n = Math.min(n, Math.max(L.cap, Math.floor((ORDERS.lifeMin * life * 0.6 * speed) / P.time) * L.cap));
    o = { item: p, f: P.perHoney ? f : null, n };
  } else o = { item: 'honey', f, n: Math.max(3, Math.round(scale)) };
  // Customers pay a premium over the stall's price at the time you fill the order.
  o.mult = Math.round((1.6 + rand(s) * 0.8 + (royal ? ROYAL_ORDERS.bonus : 0)) * 10) / 10;
  const who = royal ? ROYAL_ORDERS.who : CUSTOMERS;
  o.who = who[Math.floor(rand(s) * who.length)];
  o.until = s.t + (ORDERS.lifeMin + rand(s) * (ORDERS.lifeMax - ORDERS.lifeMin)) * life;
  if (royal) o.royal = true;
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
  return PRODUCTS[o.item] ? goodCount(s, o.item, o.f) : 0;
}

export function fillOrder(s, id) {
  const i = s.orders.findIndex((o) => o.id === id);
  if (i < 0) return 0;
  const o = s.orders[i];
  if (orderHave(s, o) < o.n - 1e-9) return 0;
  if (o.item === 'honey') { s.stock.honey[o.f] -= o.n; if (s.stock.honey[o.f] < 1e-6) delete s.stock.honey[o.f]; }
  else addGood(s, o.item, o.f, -o.n);
  const pay = orderPay(s, o);
  s.orders.splice(i, 1);
  earn(s, pay);
  s.stats.orders = (s.stats.orders || 0) + 1;
  if (o.royal) { s.stats.royal = (s.stats.royal || 0) + 1; s.life.royal = (s.life.royal || 0) + 1; }
  return pay;
}

/** Stock that open orders need, keyed "item:kind", so selling everything doesn't spoil them. */
function held(s) {
  const h = {};
  for (const o of s.orders) h[`${o.item}:${o.f}`] = (h[`${o.item}:${o.f}`] || 0) + o.n;
  return h;
}

function autoSell(s) {
  // With an apprentice at the bench, keep some honey and wax for it to work with.
  const keepHoney = lvl(s, 'apprentice') ? 30 : 0;
  const keepWax = lvl(s, 'apprentice') && (lvl(s, 'molds') || lvl(s, 'tins')) ? 5 : 0;
  sellProducts(s);
  if (s.stock.wax > keepWax) sellWax(s, s.stock.wax - keepWax);
  const h = held(s);
  for (const f of Object.keys(s.stock.honey)) {
    const keep = keepHoney + (h[`honey:${f}`] || 0);
    if (s.stock.honey[f] > keep) sellHoney(s, f, s.stock.honey[f] - keep);
  }
}

/** What selling would earn right now, keeping back order stock (for button labels). */
export function sellableHoney(s, f) {
  return Math.max(0, (s.stock.honey[f] || 0) - (held(s)[`honey:${f}`] || 0));
}
export function productsValue(s) {
  const h = held(s);
  return goods(s).reduce((a, [p, f, n]) => a + Math.max(0, n - (h[`${p}:${f}`] || 0)) * productPrice(s, p, f), 0);
}

/** Cancel the jobs waiting on a line (not the ones under way) and return their ingredients. */
export function clearLine(s, line) {
  const busy = new Set(s.bench.filter((j) => lineOf(j) === line).slice(0, LINES[line].cap));
  let n = 0;
  s.bench = s.bench.filter((j) => {
    if (lineOf(j) !== line || busy.has(j)) return true;
    const P = PRODUCTS[j.p];
    if (P.honey) s.stock.honey[j.f] = (s.stock.honey[j.f] || 0) + P.honey;
    s.stock.wax += P.wax;
    s.money += P.cost;
    n++;
    return false;
  });
  return n;
}

/** Which production line a job runs on. */
export const lineOf = (job) => PRODUCTS[job.p]?.line || 'bench';

/** Long winter evenings: the bench works 50% faster in winter. */
export const benchRate = (s) => benchSpeed(s) * (seasonOf(s.t).id === 'winter' ? 1.5 : 1);

/** Queue `n` of a product at the bench, taking the ingredients now. */
export function craft(s, p, f, n = 1) {
  const P = PRODUCTS[p];
  if (!P || !lvl(s, P.unlock)) return 0;
  if (P.perHoney && !FLOWERS[f]) return 0;
  let made = 0;
  const hold = held(s)[`honey:${f}`] || 0;
  for (let i = 0; i < n; i++) {
    if (P.honey && (s.stock.honey[f] || 0) - hold < P.honey - 1e-9) break;
    if (P.wax && s.stock.wax < P.wax - 1e-9) break;
    if (s.money < P.cost) break;
    if (P.honey) s.stock.honey[f] -= P.honey;
    if (P.wax) s.stock.wax -= P.wax;
    s.money -= P.cost;
    s.bench.push({ p, f: P.perHoney ? f : null, left: P.time });
    made++;
  }
  if (P.honey && s.stock.honey[f] < 1e-6) delete s.stock.honey[f];
  return made;
}

function finishJob(s, job) {
  const P = PRODUCTS[job.p];
  if (!P) return;
  addGood(s, job.p, job.f, 1);
  s.stats[P.stat] = (s.stats[P.stat] || 0) + 1;
}

/** Profit per second of bench time for making product p from honey f, at today's prices. */
export function benchValue(s, p, f) {
  const P = PRODUCTS[p];
  const inputs = (P.honey ? P.honey * honeyPrice(s, f) : 0) + P.wax * WAX_PRICE * signMult(s) + P.cost;
  return (productPrice(s, p, f) - inputs) / P.time;
}

/** The best thing to make next on a line, by profit per second of that line's time. */
export function bestJob(s, line) {
  let best = null;
  let bv = 0;
  for (const [p, P] of Object.entries(PRODUCTS)) {
    if ((P.line || 'bench') !== line || !lvl(s, P.unlock)) continue;
    if (P.wax && s.stock.wax < P.wax) continue;
    const h = held(s);
    const kinds = P.perHoney ? Object.keys(s.stock.honey).filter((f) => s.stock.honey[f] - (h[`honey:${f}`] || 0) >= P.honey) : [null];
    for (const f of kinds) {
      const v = benchValue(s, p, f);
      if (v > bv) { bv = v; best = [p, f]; }
    }
  }
  return best;
}

/** The apprentice keeps every line busy with whatever earns most. */
function autoBench(s) {
  for (const [line, L] of Object.entries(LINES)) {
    const queued = s.bench.filter((j) => lineOf(j) === line).length;
    if (queued >= L.cap + 2) continue;
    const b = bestJob(s, line);
    if (b) craft(s, b[0], b[1], 1);
  }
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
  if (MEADOWS[m].afterWarrant && s.goal < GOALS.length) return false;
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
/** Lb a hive is short of for winter (autumn and winter only; 0 otherwise). */
export function winterShort(s, h) {
  const se = seasonOf(s.t).id;
  if (se !== 'autumn' && se !== 'winter') return 0;
  return Math.max(0, winterNeed(s, h) - hiveHoney(h) - (h.feed || 0));
}
/** Feed syrup to every short hive until each is covered or the money runs out. Returns feeds bought. */
export function feedShort(s) {
  let n = 0;
  for (const h of s.hives) while (winterShort(s, h) > 0.05 && feedSyrup(s, h.id)) n++;
  return n;
}
export const syrupCost = (s) => Math.round(SYRUP.cost * (1 + s.hives.length * 0.2));
/** Lb of food a hive will need for the rest of this winter (or a whole winter, before it starts). */
export function winterNeed(s, h) {
  const se = seasonOf(s.t);
  const left = se.id === 'winter' ? (1 - se.frac) * SEASON_LEN : SEASON_LEN;
  return h.pop * BEE.eat * winterMult(s, h) * left;
}

/** Honey a harvest leaves in the hive from autumn on: the winter need plus 15%, unless set by hand. */
export function reserveOf(s, h) {
  if (h.manualRes) return h.reserve;
  const full = h.pop * BEE.eat * winterMult(s, h) * SEASON_LEN;
  const se = seasonOf(s.t);
  const left = se.id === 'winter' ? full * (1 - se.frac) : full;
  return Math.ceil(Math.max(5, left * 1.15 - (h.feed || 0)));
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

/** The first queen ever raised in a run's yard is free (a normal strain only); after that, the strain's price. */
export function queenCost(s, strain) {
  const Q = STRAINS[strain];
  return !Q ? Infinity : !s.stats.reared && !Q.heritage ? 0 : Q.cost;
}
export function rearQueen(s, strain) {
  const S = STRAINS[strain];
  const c = queenCost(s, strain);
  if (!lvl(s, 'yard') || s.yard.rearing || !S || !canRear(s, strain) || s.money < c) return false;
  s.money -= c;
  s.stats.reared = (s.stats.reared || 0) + 1;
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
  if (strain === 'crown') s.stats.crown = (s.stats.crown || 0) + 1;
  return true;
}

// ---------- goals and achievements ----------
export function goalStats(s) {
  return {
    harvested: s.stats.harvested, patches: Object.values(s.meadows).reduce((a, m) => a + m.plots.filter(Boolean).length, 0),
    hives: s.hives.length, earned: s.stats.earned, jars: s.stats.jars, winters: s.stats.goodWinters || 0,
    queens: s.stats.queens, meadows: Object.keys(s.meadows).length, kinds: Object.keys(s.stats.kinds),
    mead: s.stats.mead, bees: totalBees(s), orders: s.stats.orders || 0, warrantNeed: warrantNeed(s),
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
  comb50: (s) => (s.stats.comb || 0) >= 50,
  polish25: (s) => (s.stats.polish || 0) >= 25,
  cake25: (s) => (s.stats.cakes || 0) >= 25,
  winterSale: (s) => !!s.stats.winterSale,
  winters5: (s) => (s.stats.goodWinters || 0) >= 5,
  queen: (s) => s.stats.queens >= 1,
  royal: (s) => s.stats.royal >= 1,
  hill: (s) => !!s.meadows.hill,
  orchard: (s) => !!s.meadows.orchard,
  river: (s) => !!s.meadows.river,
  royalGarden: (s) => !!s.meadows.royal,
  breed1: (s) => Object.keys(s.breeds || {}).length >= 1,
  breedAll: (s) => Object.keys(s.breeds || {}).length >= Object.keys(BREED_UNLOCKS).length,
  crownHive: (s) => (s.stats.crown || 0) >= 1,
  prestige1: (s) => (s.runs || 0) >= 1,
  prestige3: (s) => (s.runs || 0) >= 3,
  favour20: (s) => (s.favour || 0) >= 20,
  star1: (s) => stars(s) >= 1,
  star5: (s) => stars(s) >= 5,
  varieties6: (s) => Object.keys(s.stats.kinds).length >= 6,
  varieties12: (s) => Object.keys(s.stats.kinds).length >= FLOWER_IDS.length,
  earn10k: (s) => s.stats.earned >= 1e4,
  earn1m: (s) => s.stats.earned >= 1e6,
  earn100m: (s) => s.stats.earned >= 1e8,
  storm: (s) => s.stats.rains >= 10,
  swarm: (s) => s.stats.swarms >= 1,
  order1: (s) => (s.stats.orders || 0) >= 1,
  royal1: (s) => (s.life?.royal || 0) >= 1,
  royal10: (s) => (s.life?.royal || 0) >= 10,
  royal30: (s) => (s.life?.royal || 0) >= 30,
  order25: (s) => (s.stats.orders || 0) >= 25,
  order100: (s) => (s.stats.orders || 0) >= 100,
};

export function checkAchievements(s) {
  const notes = [];
  for (const a of ACHIEVEMENTS) {
    if (s.ach[a.id] == null && ACH_TESTS[a.id](s)) {
      s.ach[a.id] = s.t;
      notes.push({ kind: 'ach', id: a.id, name: a.name });
    }
  }
  for (const id of unlockBreeds(s)) notes.push({ kind: 'breed', id, name: STRAINS[id].name });
  const st = stars(s);
  if (st > (s.starsSeen || 0)) { s.starsSeen = st; notes.push({ kind: 'star', n: st }); }
  const g = goalStats(s);
  while (GOALS[s.goal] && GOALS[s.goal].test(g)) {
    notes.push({ kind: 'goal', text: GOALS[s.goal].text });
    s.goal++;
    if (s.goal === GOALS.length && s.warrantAt == null) s.warrantAt = s.t;
  }
  return notes;
}

// ---------- offline ----------
const madeCount = (s) => Object.values(PRODUCTS).reduce((a, P) => a + (s.stats[P.stat] || 0), 0);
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
    year: seasonOf(s.t).year, made: madeCount(s),
  };
  const achs = [];
  const starved = new Set();
  let winters = 0;
  let left = run;
  while (left > 0) {
    const dt = Math.min(2, left);
    for (const n of step(s, dt)) {
      if (n.kind === 'ach') achs.push(n.name);
      if (n.kind === 'starving') starved.add(n.hive);
      if (n.kind === 'season' && n.season === 'winter') winters++;
    }
    left -= dt;
  }
  return {
    away: seconds, counted: run, capped: seconds > cap,
    earned: s.money - before.money, harvested: s.stats.harvested - before.harvested,
    stored: s.hives.reduce((a, h) => a + hiveHoney(h), 0) - before.stored,
    bees: totalBees(s) - before.bees, made: madeCount(s) - before.made,
    achs, starved: starved.size, winters, years: run / YEAR_LEN,
  };
}
