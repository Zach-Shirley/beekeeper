// Simulated player for the long arc. Usage: node tools/arc.mjs [seeds=5] [hours=4] [style=active|lazy]
// FAVOUR=n starts each run with n royal favour. CHAIN=1 lets the bot sell the apiary itself: after the
// warrant it sells once its favour gained per hour of the current run falls 5% below that run's peak.
// The bot checks in every `tick` seconds of game time (one game second = one real second),
// harvests, sells, sows the best flower for each empty plot, buys hives, supers and upgrades
// when it can afford them, raises queens and opens meadows. It prints when each goal was reached.
import * as S from '../src/sim.js';
import { FAVOUR, FLOWERS, GOALS, MEADOWS, MEADOW_IDS, LINES, PRODUCTS, STRAINS, UPGRADES } from '../src/data.js';

if (process.env.WEXP) FAVOUR.warrantExp = +process.env.WEXP;
if (process.env.OEXP) FAVOUR.overflowExp = +process.env.OEXP;
const seeds = +(process.argv[2] || 5);
const hours = +(process.argv[3] || 4);
const style = process.argv[4] || 'active';
const tick = style === 'lazy' ? 60 : 10; // how often the bot acts (s)

const qScore = (q) => (STRAINS[q].forage || 1) * (STRAINS[q].cap || 1) * (1 + 0.1 * ((STRAINS[q].wax || 1) - 1));

// Pick the flower for plot i: the best value that keeps the meadow's bloom spread across seasons.
function bestFlower(s, m, i) {
  const plots = s.meadows[m].plots;
  const count = {};
  plots.forEach((p, j) => { if (p && j !== i) count[p.f] = (count[p.f] || 0) + 1; });
  let best = null, bv = 0;
  for (const [f, F] of Object.entries(FLOWERS)) {
    if (!S.canGrow(f, m) || !S.flowerReady(s, f) || F.cost > s.money) continue;
    // Diminishing value for repeats, so the bot plants a mix (as the variety bonus rewards).
    const v = (F.rate * F.price * F.seasons.length) / (1 + 0.5 * (count[f] || 0));
    if (v > bv) { bv = v; best = f; }
  }
  return best;
}
const plotValue = (s, m, i) => {
  const p = s.meadows[m].plots[i];
  if (!p) return 0;
  const count = {};
  s.meadows[m].plots.forEach((q, j) => { if (q && j !== i) count[q.f] = (count[q.f] || 0) + 1; });
  const F = FLOWERS[p.f];
  return (F.rate * F.price * F.seasons.length) / (1 + 0.5 * (count[p.f] || 0));
};

function act(s) {
  S.harvestAll(s);
  // Use the bench before selling.
  const honeyKinds = Object.keys(s.stock.honey).sort((a, b) => FLOWERS[b].price - FLOWERS[a].price);
  // Make what open orders ask for first.
  for (const o of s.orders) {
    if (o.item === 'honey') continue;
    const short = o.n - S.orderHave(s, o) - s.bench.filter((j) => j.p === o.item && j.f === o.f).length;
    if (short > 0) S.craft(s, o.item, o.f || 'clover', short);
  }
  // Keep each production line busy for about a minute, like a player checking in.
  for (const [line, L] of Object.entries(LINES)) {
    let budget = 60 * (line === 'bench' ? S.benchRate(s) : L.cap) - s.bench.filter((j) => S.lineOf(j) === line).reduce((a, j) => a + j.left, 0);
    for (let k = 0; k < 40 && budget > 0; k++) {
      const b = S.bestJob(s, line);
      if (!b || !S.craft(s, b[0], b[1], 1)) break;
      budget -= PRODUCTS[b[0]].time;
    }
  }
  for (const o of [...s.orders]) S.fillOrder(s, o.id);
  S.sellAll(s);
  if (s.swarm) S.catchSwarm(s);
  for (const h of s.hives) if (h.mites) S.treatMites(s, h.id);

  // Shopping, cheapest useful thing first, a few passes.
  for (let pass = 0; pass < 30; pass++) {
    const opts = [];
    for (const m of Object.keys(s.meadows)) {
      const M = s.meadows[m];
      M.plots.forEach((p, i) => {
        const f = bestFlower(s, m, i);
        if (!f) return;
        const F = FLOWERS[f];
        if (!p) opts.push({ c: F.cost, go: () => S.sow(s, m, i, f) });
        else if (f !== p.f && F.cost > FLOWERS[p.f].cost && F.rate * F.price * F.seasons.length > 1.6 * plotValue(s, m, i))
          opts.push({ c: FLOWERS[f].cost * 1.2, go: () => S.sow(s, m, i, f) });
      });
      if (M.plots.every(Boolean) && M.plots.length < MEADOWS[m].maxPlots) opts.push({ c: S.plotCost(s, m), go: () => S.addPlot(s, m) });
      const fx = S.forage(s)[m];
      if (S.hivesIn(s, m).length < MEADOWS[m].hives && (fx.S > fx.D * 0.8 || S.seasonOf(s.t).id === 'winter')) opts.push({ c: S.hiveCost(s), go: () => S.buildHive(s, m) });
    }
    for (const f of Object.keys(FLOWERS)) if (FLOWERS[f].seed && !s.stock.seeds?.[f]) opts.push({ c: FLOWERS[f].seed * 0.6, go: () => S.buySeeds(s, f) });
    for (const h of s.hives) if (S.hiveHoney(h) > S.hiveCap(h) * 0.6 && h.supers < 6) opts.push({ c: S.superCost(h), go: () => S.addSuper(s, h.id) });
    for (const id of Object.keys(UPGRADES)) if (S.lvl(s, id) < UPGRADES[id].max) opts.push({ c: S.upgradeCost(id, S.lvl(s, id)) * (id === 'lantern' ? 3 : 1), go: () => S.buyUpgrade(s, id) });
    for (const m of MEADOW_IDS) if (!s.meadows[m]) { if (!MEADOWS[m].afterWarrant || s.goal >= GOALS.length) opts.push({ c: MEADOWS[m].cost, go: () => S.buyMeadow(s, m) }); break; }
    if (S.lvl(s, 'yard') && !s.yard.rearing) {
      const plain = s.hives.find((h) => !h.queen) || s.hives.find((h) => h.queen !== 'royal');
      // Rear the best queen it can comfortably afford (6x her cost), if some hive has a worse one.
      const best = Object.keys(STRAINS).filter((q) => S.canRear(s, q) && (s.money > S.queenCost(s, q) * 6 || q === 'golden')).sort((a, b) => qScore(b) - qScore(a))[0];
      const worst = Math.min(...s.hives.map((h) => (h.queen ? qScore(h.queen) : 1)));
      if (best && qScore(best) > worst) opts.push({ c: S.queenCost(s, best), go: () => S.rearQueen(s, best) });
    }
    opts.sort((a, b) => a.c - b.c);
    const o = opts.find((x) => x.c <= s.money);
    if (!o || !o.go()) break;
  }
  // Give each waiting queen to the hive with the weakest queen, if she is better.
  for (let guard = 0; s.yard.queens.length && guard < 20; guard++) {
    const qs = s.yard.queens;
    const i = qs.reduce((bi, q, k) => (qScore(q) > qScore(qs[bi]) ? k : bi), 0);
    const h = s.hives.reduce((w, x) => ((x.queen ? qScore(x.queen) : 1) < (w.queen ? qScore(w.queen) : 1) ? x : w), s.hives[0]);
    if (!h || (h.queen ? qScore(h.queen) : 1) >= qScore(qs[i])) break;
    S.installQueen(s, i, h.id);
  }
  // Keep the winter reserve sensible, and feed syrup to any hive short for winter.
  const se = S.seasonOf(s.t).id;
  for (const h of s.hives) {
    if (se === 'autumn' || se === 'winter') while (S.hiveHoney(h) + (h.feed || 0) < S.winterNeed(s, h) * 1.1 && S.feedSyrup(s, h.id));
  }
}

const results = [];
for (let seed = 1; seed <= seeds; seed++) {
  let s = S.newGame(seed, 0);
  s.favour = +(process.env.FAVOUR || 0);
  const sales = [];
  let peak = 0;
  const when = {};
  const goalsAt = [];
  let t = 0;
  while (t < hours * 3600) {
    for (let i = 0; i < tick; i += 2) for (const n of S.step(s, 2)) {
      if (n.kind === 'goal') goalsAt.push([n.text, s.t]);
      if (n.kind === 'ach') when[n.id] = s.t;
    }
    t += tick;
    act(s);
    if (process.env.CHAIN) {
      const g = S.favourGain(s);
      const rate = g / s.t;
      if (g > 0 && rate > peak) peak = rate;
      else if (g > 0 && rate < peak * 0.95) {
        sales.push({ at: t, run: s.t, gain: g, favour: s.favour + g, warrant: goalsAt.at(-1)?.[1], breeds: Object.keys(s.breeds || {}).length });
        s = S.sellApiary(s, 0);
        peak = 0;
        goalsAt.length = 0;
      }
    }
    if (process.env.PROBE && seed === 1 && t % 900 === 0) {
      const fx = S.forage(s);
      const m = Object.entries(fx).map(([k, v]) => `${k} S${v.S.toFixed(2)} D${v.D.toFixed(2)}`).join(' ');
      const plots = Object.values(s.meadows).flatMap((M) => M.plots.map((p) => p ? p.f.slice(0, 4) : '-')).join(',');
      console.log(`${(t / 60).toFixed(0)}m ${S.seasonOf(s.t).id.slice(0, 3)} money ${s.money.toFixed(0)} earned ${s.stats.earned.toFixed(0)} hives ${s.hives.length} ${m} | ${plots} | up ${JSON.stringify(s.up)}`);
    }
  }
  results.push({ sales, gain: S.favourGain(s), stars: S.stars(s), royal: !!s.meadows.royal, seed, goalsAt, when, money: s.money, earned: s.stats.earned, hives: s.hives.length, bees: S.totalBees(s), goal: s.goal, ach: Object.keys(s.ach).length, meadows: Object.keys(s.meadows) });
}

const fmt = (t) => t == null ? '  —  ' : `${String(Math.floor(t / 3600)).padStart(1)}h${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}`;
console.log(`style=${style} seeds=${seeds} hours=${hours}`);
for (const g of GOALS) {
  const ts = results.map((r) => r.goalsAt.find((x) => x[0] === g.text)?.[1]).filter((x) => x != null).sort((a, b) => a - b);
  const med = ts.length ? ts[Math.floor(ts.length / 2)] : null;
  console.log(`${fmt(med)}  ${ts.length}/${seeds}  ${g.text}`);
}
for (const r of results) console.log(`gain ${r.gain} stars ${r.stars} royal ${r.royal} seed ${r.seed}: goals ${r.goal}/${GOALS.length}, ach ${r.ach}, hives ${r.hives}, bees ${Math.round(r.bees)}, earned ${r.earned.toExponential(2)}, meadows ${r.meadows.join(',')}`);

if (process.env.CHAIN) {
  for (const r of results) {
    console.log(`seed ${r.seed} sales:`);
    for (const x of r.sales) console.log(`  sold at ${fmt(x.at)} total · run ${fmt(x.run)} (warrant at ${fmt(x.warrant)}) · +${x.gain} → ${x.favour} favour · ${x.breeds} breeds`);
    console.log(`  ${r.sales.length} sales; mean run ${fmt(r.sales.reduce((a, x) => a + x.run, 0) / Math.max(1, r.sales.length))}; shortest after the first 3: ${fmt(Math.min(...r.sales.slice(3).map((x) => x.run)))}`);
    console.log(`  then: goal ${r.goal}/${GOALS.length}, favour ${r.sales.at(-1)?.favour ?? 0}`);
  }
}
