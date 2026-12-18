// Headless, muted smoke play. Usage: node tools/playtest.mjs <url> [outDir]
// Plays the first minutes by tapping the real UI at 375x812 (touch) and 1280x800, fast-forwards
// game time through the debug handle, checks an old save loads, and saves screenshots.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:5463/play/beekeeper/';
const out = process.argv[3] || 'playtest-out';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--mute-audio'] });
const problems = [];

async function session(name, opts) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => { try { localStorage.setItem('beekeeper.muted', '1'); } catch {} });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/ServiceWorker/.test(m.text())) problems.push(`${name} console: ${m.text()}`); });
  await page.goto(url);
  await page.click('#start');
  const shot = (n) => page.screenshot({ path: path.join(out, `${name}-${n}.png`) });
  const ff = (sec) => page.evaluate((t) => { const b = window.__bee; for (let i = 0; i < t * 4; i++) b.S.step(b.s, 0.25); b.ui.dirty = true; }, sec);
  const tapHive = async () => {
    const p = await page.evaluate(() => window.__bee.hivePoint(1));
    await (opts.hasTouch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
  };
  await page.waitForTimeout(500);
  await shot('1-start');
  await ff(20);
  await tapHive();
  await page.waitForTimeout(300);
  const harvested = await page.evaluate(() => window.__bee.s.stats.harvested);
  if (!(harvested > 0)) problems.push(`${name}: tapping the hive did not harvest`);
  await page.click('#tabs button[data-a=stall]');
  await page.click('button[data-act=sellAll]');
  const earned = await page.evaluate(() => window.__bee.s.stats.earned);
  if (!(earned > 0)) problems.push(`${name}: selling earned nothing`);
  await shot('2-sold');
  // Sow two plots through the Meadow tab.
  await page.click('#tabs button[data-a=meadow]');
  for (let i = 2; i < 4; i++) {
    await page.evaluate(() => { window.__bee.s.money += 30; });
    await page.click(`button.plot[data-a="${i}"]`);
    await page.click('button[data-act=sow][data-a=dandelion]');
  }
  const sown = await page.evaluate(() => window.__bee.s.meadows.home.plots.filter(Boolean).length);
  if (sown < 4) problems.push(`${name}: sowing failed (${sown} plots)`);
  await ff(400); // into winter
  await page.click('#tabs button[data-a=hives]');
  await shot('3-winter');
  // Pause, mute toggles and keys.
  await page.click('#pauseBtn');
  const t0 = await page.evaluate(() => window.__bee.s.t);
  await page.waitForTimeout(1200);
  const t1 = await page.evaluate(() => window.__bee.s.t);
  if (t1 !== t0) problems.push(`${name}: time moved while paused`);
  await page.click('#paused');
  await page.click('#tabs button[data-a=shop]');
  await shot('4-shop');
  await page.click('#tabs button[data-a=goals]');
  await shot('5-goals');
  // Mid-game stall: every product unlocked, a mix of honeys, then craft through the real buttons.
  await page.evaluate(() => {
    const b = window.__bee;
    b.s.money = 2e6;
    for (const id of ['labels', 'combframes', 'molds', 'tins', 'cellar', 'oven']) b.S.buyUpgrade(b.s, id);
    Object.assign(b.s.stock.honey, { clover: 40, dandelion: 25 });
    b.s.stock.wax = 12;
    b.ui.dirty = true;
  });
  await page.click('#tabs button[data-a=stall]');
  const crafts = await page.locator('button[data-act=craft]').count();
  if (crafts < 8) problems.push(`${name}: only ${crafts} craft buttons with every product unlocked`);
  for (let i = 0; i < Math.min(crafts, 4); i++) await page.locator('button[data-act=craft]').nth(i).click();
  await ff(20);
  await page.waitForTimeout(500);
  const made = await page.evaluate(() => window.__bee.S.goods(window.__bee.s).length);
  if (!made) problems.push(`${name}: nothing was made at the bench`);
  await shot('6-stall');
  // After the warrant: open the Royal Garden and check the star line.
  await page.evaluate(() => {
    const b = window.__bee;
    b.s.money = 5e9;
    for (const m of ['hill', 'orchard', 'river']) b.S.buyMeadow(b.s, m);
    b.s.goal = 23; b.s.stats.earned = 3e9;
    b.S.buyMeadow(b.s, 'royal');
    b.s.t = 600 * 3 + 200;
    for (let i = 0; i < 12; i++) b.S.sow(b.s, 'royal', i, ['heather', 'orange', 'meadowsweet', 'lavender'][i % 4]);
    b.act('meadow', 'royal');
  });
  await page.waitForTimeout(800);
  const goalText = await page.locator('#goal').innerText();
  if (!/warrant/i.test(goalText) || !/star/i.test(goalText)) problems.push(`${name}: no warrant/star line after the last goal: ${goalText}`);
  await shot('7-royal');
  // Sell the apiary through the Goals tab button.
  await page.evaluate(() => { window.confirm = () => true; });
  await page.click('#tabs button[data-a=goals]');
  await page.click('button[data-act=prestige]');
  await page.waitForTimeout(600);
  const pr = await page.evaluate(() => ({ f: window.__bee.s.favour, g: window.__bee.s.goal, h: window.__bee.s.hives.length }));
  if (!(pr.f > 0 && pr.g === 0 && pr.h === 1)) problems.push(`${name}: selling the apiary did not reset with favour: ${JSON.stringify(pr)}`);
  await page.reload();
  await page.waitForTimeout(800);
  const kept = await page.evaluate(() => window.__bee.s && window.__bee.s.favour);
  if (kept !== pr.f) problems.push(`${name}: favour lost on reload (${kept})`);
  await shot('8-prestige');
  // Reload keeps the save.
  const before = await page.evaluate(() => window.__bee.s.stats.harvested);
  await page.reload();
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => window.__bee.s?.stats.harvested);
  if (Math.abs(after - before) > 1e-6) problems.push(`${name}: save did not survive reload (${before} vs ${after})`);
  await ctx.close();
}

async function oldSave() {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => {
    localStorage.setItem('beekeeper.muted', '1');
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      // A minimal v0-style save: missing yard, events, feed and newer stats.
      localStorage.setItem('beekeeper.save', JSON.stringify({ v: 0, seed: 5, t: 300, money: 123, lastSeen: Date.now() - 600000,
        meadows: { home: { plots: [{ f: 'clover' }, null, null, null, null, null] } },
        hives: [{ id: 1, meadow: 'home', pop: 9000, honey: { clover: 4 }, supers: 0 }], nextHive: 2,
        stock: { honey: { clover: 2 }, wax: 0, jars: {}, candles: 0, mead: {} }, bench: [], up: {}, stats: { harvested: 5, earned: 50 }, ach: {}, goal: 1, log: [] }));
    }
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`old save: ${e.message}`));
  await page.goto(url);
  await page.waitForTimeout(1000);
  const ok = await page.evaluate(() => !!window.__bee.s && window.__bee.s.v === 1 && window.__bee.s.hives[0].feed >= 0);
  if (!ok) problems.push('old save did not load');
  await page.screenshot({ path: path.join(out, 'old-save.png') });
  await ctx.close();
}

await session('phone', { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
await session('desktop', { viewport: { width: 1280, height: 800 } });
await oldSave();
await browser.close();
console.log(problems.length ? `PROBLEMS:\n${problems.join('\n')}` : 'OK: no problems');
console.log(`screenshots in ${out}`);
