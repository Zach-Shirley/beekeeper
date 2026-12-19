import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/sim.js';
import { ACHIEVEMENTS, FLOWERS, GOALS, SEASON_LEN } from '../src/data.js';

const run = (s, sec) => { for (let i = 0; i < sec; i += 1) S.step(s, 1); };

test('a new game makes honey within the first minute and it sells', () => {
  const s = S.newGame(1, 0);
  run(s, 30);
  const got = S.harvest(s, 1);
  assert.ok(got > 1, `harvested ${got}`);
  const v = S.sellAll(s);
  assert.ok(v > 5, `sold for ${v}`);
  S.checkAchievements(s);
  assert.equal(s.goal >= 1, true);
});

test('honey takes the mix of the flowers in bloom', () => {
  const s = S.newGame(2, 0);
  run(s, 60);
  const h = s.hives[0];
  assert.ok(h.honey.dandelion > 0 && h.honey.clover > 0);
  assert.ok(h.honey.clover > h.honey.dandelion, 'clover gives more nectar');
});

test('variety bonus rewards more kinds of flower in bloom', () => {
  assert.equal(S.varietyBonus(1), 1);
  assert.ok(Math.abs(S.varietyBonus(3) - 1.3) < 1e-9);
  assert.equal(S.varietyBonus(12), S.varietyBonus(6));
});

test('winter eats stores; a fed hive survives and an empty one starves', () => {
  const s = S.newGame(3, 0);
  S.buildHive(Object.assign(s, { money: 1e6 }), 'home');
  s.t = SEASON_LEN * 3; // start of winter
  const [a, b] = s.hives;
  a.honey = { clover: 40 }; a.feed = 0;
  b.honey = {}; b.feed = 0;
  run(s, SEASON_LEN - 1);
  assert.equal(a.starving, false);
  assert.ok(S.hiveHoney(a) < 40);
  assert.equal(b.starving, true);
  assert.equal(s.winterOk, false);
  // Feeding syrup fixes it.
  assert.ok(S.feedSyrup(s, b.id));
  assert.ok(b.feed >= 10);
});

test('harvest in autumn leaves the winter reserve', () => {
  const s = S.newGame(4, 0);
  s.t = SEASON_LEN * 2 + 1;
  const h = s.hives[0];
  h.honey = { clover: 30 };
  h.reserve = 20;
  h.manualRes = true;
  const got = S.harvest(s, h.id);
  assert.ok(Math.abs(got - 10) < 1e-9);
  assert.ok(Math.abs(S.hiveHoney(h) - 20) < 1e-9);
  // Auto reserve covers the whole winter's need with a margin.
  h.manualRes = false;
  h.honey = { clover: 80 };
  S.harvest(s, h.id);
  assert.ok(S.hiveHoney(h) + h.feed >= S.winterNeed(s, h) * 1.1);
});

test('bench turns honey into jars worth more than bulk', () => {
  const s = S.newGame(5, 0);
  s.money = 1000;
  S.buyUpgrade(s, 'labels');
  s.stock.honey.clover = 5;
  assert.equal(S.craft(s, 'jar', 'clover', 10), 5);
  run(s, 20);
  assert.equal(s.stock.jars.clover, 5);
  assert.ok(S.productPrice(s, 'jar', 'clover') > S.honeyPrice(s, 'clover'));
});

test('offline progress is capped and reported', () => {
  const s = S.newGame(6, 0);
  const r = S.runOffline(s, 20 * 3600);
  assert.equal(r.capped, true);
  assert.equal(r.counted, 8 * 3600);
  assert.ok(Math.abs(s.t - 8 * 3600) < 1e-6);
});

test('old or partial saves load', () => {
  const s = S.newGame(7, 0);
  const old = JSON.parse(JSON.stringify(s));
  delete old.stats.kinds; delete old.yard; delete old.events; delete old.hives[0].feed; old.v = 0;
  const m = S.migrate(old);
  assert.ok(m && m.yard && m.events && m.stats.kinds);
  assert.equal(m.hives[0].feed, 12);
  run(m, 10);
  assert.equal(S.migrate(null), null);
  assert.equal(S.migrate({ junk: 1 }), null);
});

test('content counts: 18 flowers, 20+ goals, at least 15 achievements', () => {
  assert.equal(Object.keys(FLOWERS).length, 18);
  assert.ok(GOALS.length >= 20);
  assert.ok(ACHIEVEMENTS.length >= 15);
});

test('every action spends money correctly and refuses when broke', () => {
  const s = S.newGame(8, 0);
  s.money = 0;
  assert.equal(S.buildHive(s, 'home'), false);
  assert.equal(S.buyUpgrade(s, 'labels'), false);
  s.money = 100;
  assert.equal(S.buildHive(s, 'home'), true);
  assert.equal(s.money, 40);
});

test('customers place orders; filling pays more than selling, and selling all keeps their stock', () => {
  const s = S.newGame(9, 0);
  run(s, 200);
  assert.ok(s.orders.length >= 1, 'an order arrived');
  const o = s.orders[0];
  o.item = 'honey'; o.f = 'clover'; o.n = 5; o.mult = 2;
  s.orders = [o];
  s.stock.honey.clover = 8;
  S.sellAll(s);
  assert.ok(Math.abs(s.stock.honey.clover - 5) < 1e-9, 'kept 5 lb for the order');
  const before = s.money;
  const pay = S.fillOrder(s, o.id);
  assert.ok(Math.abs(pay - 5 * S.honeyPrice(s, 'clover') * 2) < 0.1);
  assert.ok(Math.abs(s.money - before - pay) < 1e-9);
  assert.equal(s.stats.orders, 1);
  // Orders expire.
  s.orders = [{ ...o, id: 99, until: s.t + 5 }];
  run(s, 6);
  assert.ok(!s.orders.some((x) => x.id === 99));
});

test('seasonal market: honey dearer in winter, candles too; bench faster in winter', () => {
  const s = S.newGame(10, 0);
  const spring = S.honeyPrice(s, 'clover');
  s.t = 3 * 150 + 1;
  assert.ok(S.honeyPrice(s, 'clover') > spring * 1.3);
  assert.ok(S.productPrice(s, 'candle') > 9 * 1.5);
  assert.ok(S.benchRate(s) > S.benchSpeed(s));
});

test('every product can be made, sold and ordered', async () => {
  const { PRODUCTS, UPGRADES } = await import('../src/data.js');
  const s = S.newGame(11, 0);
  s.money = 1e9;
  for (const P of Object.values(PRODUCTS)) assert.ok(UPGRADES[P.unlock], P.unlock), S.buyUpgrade(s, P.unlock);
  s.stock.honey.clover = 100; s.stock.wax = 50;
  for (const [p, P] of Object.entries(PRODUCTS)) assert.equal(S.craft(s, p, 'clover', 2), 2, p);
  run(s, 400);
  for (const [p, P] of Object.entries(PRODUCTS)) assert.equal(S.goodCount(s, p, 'clover'), 2, p);
  s.orders = [];
  assert.ok(S.sellProducts(s) > 0);
  assert.equal(S.goods(s).length, 0);
});

test('auto reserve brings an untended apiary through winter in normal weather', () => {
  const s = S.newGame(12, 0);
  s.money = 1e4;
  S.buildHive(s, 'home'); S.buildHive(s, 'home');
  // An offline player with the extractor: harvests run all autumn.
  S.buyUpgrade(s, 'extractor');
  s.events.next = 1e9; // no frosts or other events
  run(s, 600);
  assert.ok(s.stats.goodWinters >= 1, 'came through winter');
});

test('selling, crafting and the apprentice leave order stock alone', () => {
  const s = S.newGame(13, 0);
  s.money = 1e6;
  for (const u of ['labels', 'cellar', 'apprentice']) S.buyUpgrade(s, u);
  s.stock.honey.clover = 40;
  s.orders = [{ id: 1, item: 'honey', f: 'clover', n: 30, mult: 2, who: 'the inn', until: 1e9 }];
  S.sellHoney(s, 'clover');
  assert.ok(s.stock.honey.clover >= 30);
  run(s, 60);
  assert.ok(s.stock.honey.clover >= 30 - 1e-9, `left ${s.stock.honey.clover}`);
  assert.ok(S.fillOrder(s, 1) > 0);
});

test('queued jobs can be cancelled for their ingredients', () => {
  const s = S.newGame(14, 0);
  s.money = 1e4;
  S.buyUpgrade(s, 'labels');
  s.stock.honey.clover = 10;
  S.craft(s, 'jar', 'clover', 10);
  assert.equal(S.clearLine(s, 'bench'), 9);
  assert.equal(s.stock.honey.clover, 9);
});

test('after the warrant: stars raise prices and the Royal Garden grows every flower', async () => {
  const { GOALS } = await import('../src/data.js');
  const s = S.newGame(15, 0);
  s.money = 1e12;
  assert.equal(S.buyMeadow(s, 'royal'), false, 'not before the warrant');
  for (const m of ['hill', 'orchard', 'river']) S.buyMeadow(s, m);
  assert.equal(S.buyMeadow(s, 'royal'), false);
  s.goal = GOALS.length;
  const p0 = S.honeyPrice(s, 'clover');
  s.stats.earned = 2.6e10;
  assert.equal(S.stars(s), 2);
  assert.ok(Math.abs(S.honeyPrice(s, 'clover') / p0 - 1.21) < 1e-9);
  assert.ok(S.buyMeadow(s, 'royal'));
  assert.ok(S.sow(s, 'royal', 0, 'heather') && S.sow(s, 'royal', 1, 'orange') && S.sow(s, 'royal', 2, 'meadowsweet'));
});

test('first-winter frosts are mild', () => {
  const s = S.newGame(16, 0);
  s.t = 450;
  s.events.active.push({ kind: 'frost', until: 1e9 });
  s.events.next = 1e9;
  const h = s.hives[0];
  h.honey = { clover: 1000 }; h.feed = 0; h.pop = 20000;
  const a = S.hiveHoney(h);
  S.step(s, 1);
  const used1 = a - S.hiveHoney(h);
  s.t = 450 + 600;
  const b = S.hiveHoney(h);
  S.step(s, 1);
  const used2 = b - S.hiveHoney(h);
  assert.ok(used2 / used1 > 1.25, `${used1} vs ${used2}`);
});

test('selling the apiary: favour carries over and makes the next run richer', async () => {
  const { GOALS, FAVOUR } = await import('../src/data.js');
  const s = S.newGame(17, 0);
  assert.equal(S.favourGain(s), 0, 'nothing before the warrant');
  assert.equal(S.sellApiary(s), null);
  s.goal = GOALS.length;
  s.stats.earned = 9 * FAVOUR.per * 1.01;
  s.ach = { first: 1 };
  assert.equal(S.favourGain(s), 3);
  const p0 = S.honeyPrice(S.newGame(1, 0), 'clover');
  const n = S.sellApiary(s, 0);
  assert.equal(n.favour, 3);
  assert.equal(n.runs, 1);
  assert.equal(n.goal, 0);
  assert.equal(n.hives.length, 1);
  assert.ok(n.ach.first != null, 'achievements kept');
  assert.ok(Math.abs(S.honeyPrice(n, 'clover') / p0 - 1.3) < 1e-9);
  assert.ok(Math.abs(S.patchRate(n, 'clover', 'spring', {}) / S.patchRate(S.newGame(1, 0), 'clover', 'spring', {}) - 1.15) < 1e-9);
  // survives a save round trip
  const back = S.migrate(JSON.parse(JSON.stringify(n)));
  assert.equal(back.favour, 3);
  assert.equal(back.life.earned, s.stats.earned);
});

test('achievements earned at time 0 of a new run fire once; best run is the warrant time', async () => {
  const { GOALS, FAVOUR } = await import('../src/data.js');
  const s = S.newGame(18, 0);
  s.goal = GOALS.length - 1;
  s.t = 4000;
  s.stats.earned = 3e8;
  s.money = 0;
  S.checkAchievements(s); // completes the last goal
  assert.equal(s.warrantAt, 4000);
  s.t = 9000;
  s.stats.earned = 16 * FAVOUR.per;
  const n = S.sellApiary(s, 0);
  assert.equal(n.life.bestRun, 4000);
  const first = S.checkAchievements(n).filter((x) => x.kind === 'ach').map((x) => x.id);
  assert.ok(first.includes('prestige1'));
  const again = S.checkAchievements(n).filter((x) => x.kind === 'ach');
  assert.equal(again.length, 0);
});

test('the warrant target rises with favour, and stars scale with it', () => {
  const s = S.newGame(19, 0);
  assert.equal(S.warrantNeed(s), 2.5e8);
  s.favour = 10;
  assert.ok(S.warrantNeed(s) > 2.5e8 * 2);
  const g = S.goalStats(s);
  assert.equal(g.warrantNeed, S.warrantNeed(s));
  assert.ok(S.nextStarAt(s) >= S.warrantNeed(s) * 10 - 1);
});

test('heritage breeds unlock across runs and wait in the next apiary', async () => {
  const { GOALS, FAVOUR, STRAINS } = await import('../src/data.js');
  let s = S.newGame(20, 0);
  s.money = 1e9;
  S.buyUpgrade(s, 'yard');
  assert.equal(S.rearQueen(s, 'black'), false, 'locked before any sale');
  s.goal = GOALS.length;
  s.favour = 9;
  s.stats.earned = 4 * FAVOUR.per; // +2 favour, 11 in all
  s = S.sellApiary(s, 0);
  assert.deepEqual(Object.keys(s.breeds).sort(), ['black', 'ligurian']);
  assert.deepEqual(s.yard.queens, ['ligurian'], 'only the strongest unlocked breed comes free');
  // queens can be installed before the yard is bought
  assert.ok(S.installQueen(s, 0, s.hives[0].id));
  const h = s.hives[0];
  assert.ok(S.forageMult(h) > 1);
  // wax trait
  s.yard.queens = ['waxer']; s.breeds.waxer = true;
  const w0 = (() => { const t = S.newGame(1, 0); t.hives[0].honey = { clover: 20 }; S.harvest(t, t.hives[0].id); return t.stock.wax; })();
  S.installQueen(s, 0, h.id);
  h.honey = { clover: 20 };
  S.harvest(s, h.id);
  assert.ok(Math.abs(s.stock.wax / w0 - STRAINS.waxer.wax) < 1e-9);
  const back = S.migrate(JSON.parse(JSON.stringify(s)));
  assert.ok(back.breeds.black && back.breeds.waxer);
});

test('past 100 favour the warrant target grows linearly', () => {
  const s = S.newGame(21, 0);
  s.favour = 100; const a = S.warrantNeed(s);
  s.favour = 210; const b = S.warrantNeed(s);
  assert.ok(Math.abs(b / a - 2) < 1e-9); // (1+21)/(1+10) = 2
  s.favour = 99.999; assert.ok(Math.abs(S.warrantNeed(s) / a - 1) < 1e-4, 'continuous at the threshold');
});

test('favour for lingering past 3x the warrant grows slowly and continuously', () => {
  const s = S.newGame(22, 0);
  s.favour = 20;
  const cap = 3 * S.warrantNeed(s);
  assert.ok(Math.abs(S.favourFor(s, cap * 0.9999) - S.favourFor(s, cap)) < 0.01);
  const a = S.favourFor(s, cap);
  assert.ok(S.favourFor(s, cap * 16) / a < 2.01, 'sixteen times the coins gives only twice the favour');
  s.goal = 99; s.stats.earned = cap * 3;
  const next = S.nextFavourAt(s);
  assert.ok(next > s.stats.earned && Math.floor(S.favourFor(s, next * 1.0001)) === S.favourGain(s) + 1);
});

test('royal commissions come only after the warrant, pay more and are counted across sales', () => {
  const s = S.newGame(31, 0);
  s.meadows.home.plots[0] = { f: Object.keys(FLOWERS)[0], age: 0 };
  for (let i = 0; i < 200; i++) assert.ok(!S.newOrder(s)?.royal, 'no royal orders before the warrant');
  s.goal = GOALS.length;
  const os = Array.from({ length: 300 }, () => S.newOrder(s));
  const royal = os.filter((o) => o.royal), plain = os.filter((o) => !o.royal);
  assert.ok(royal.length > 60 && royal.length < 150, `about a third are royal (${royal.length})`);
  assert.ok(Math.min(...royal.map((o) => o.mult)) > Math.max(...plain.map((o) => o.mult)), 'royal premium is higher');
  const o = royal.find((x) => x.item === 'honey');
  s.orders = [o]; s.stock.honey[o.f] = o.n;
  assert.ok(S.fillOrder(s, o.id) > 0);
  assert.equal(s.stats.royal, 1);
  S.checkAchievements?.(s);
  s.stats.earned = 1e12;
  const n = S.sellApiary(s, 0);
  assert.equal(n.life.royal, 1, 'kept after a sale');
});

test('winterShort flags hungry hives only in autumn and winter, and feedShort covers them', () => {
  const s = S.newGame(41, 0);
  const h = s.hives[0];
  h.pop = 30000;
  assert.equal(S.winterShort(s, h), 0, 'not in spring');
  s.t = 2 * SEASON_LEN + 1; // autumn
  assert.ok(S.winterShort(s, h) > 0);
  s.money = 1e6;
  assert.ok(S.feedShort(s) > 0);
  assert.ok(S.winterShort(s, h) <= 0.05 || h.feed >= 60);
});

test('the first normal queen raised in a run is free, the next costs full price', () => {
  const s = S.newGame(51, 0);
  s.up.yard = 1;
  s.money = 0;
  assert.equal(S.queenCost(s, 'golden'), 0);
  assert.ok(S.rearQueen(s, 'golden'));
  assert.ok(S.queenCost(s, 'golden') > 0);
});

test('bestReplant suggests a clearly better flower for the weakest plot and doReplant sows it', () => {
  const s = S.newGame(61, 0);
  s.money = 2000;
  const r = S.bestReplant(s, 'home');
  assert.ok(r && S.flowerValue(r.to) >= 2 * S.flowerValue(s.meadows.home.plots[r.i]?.f || 'dandelion') - 1e-9);
  assert.ok(S.doReplant(s, r));
  assert.equal(s.meadows.home.plots[r.i].f, r.to);
});
