import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

import { serve } from './serve.mjs';

const url = process.argv.find(s => s.startsWith('https://'));
const site = url ? { url } : await serve();
const out = 'showcase/resources-' + new URL(site.url).hostname;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const samples = [],
  errors = [];

async function cycle(touch) {
  const page = await browser.newPage({
    viewport: touch ? { width: 844, height: 390 } : { width: 1440, height: 900 },
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: touch ? 2 : 1,
    reducedMotion: 'reduce'
  });
  page.setDefaultTimeout(30000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 230));
  });
  page.on('response', r => {
    if (!(r.ok() || r.status() === 304)) errors.push(r.status() + ' ' + r.url());
  });
  // Count explicit WebGL allocations and releases. WeakSets let Chrome
  // collect handles when the game drops its last reference to them.
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const data = (window.resources = {});
    for (const name of ['Texture', 'Buffer', 'VertexArray', 'Program', 'Framebuffer', 'Renderbuffer']) {
      const owned = new WeakSet();
      const make = gl['create' + name],
        free = gl['delete' + name];
      data[name] = 0;
      gl['create' + name] = function (...args) {
        const item = make.apply(this, args);
        if (item) {
          owned.add(item);
          data[name]++;
        }
        return item;
      };
      gl['delete' + name] = function (item) {
        if (item && owned.delete(item)) data[name]--;
        return free.call(this, item);
      };
    }
  });
  const cdp = await page.context().newCDPSession(page);
  const visible = selector => page.locator(selector).waitFor();
  async function action(key) {
    await page.locator('#loader').waitFor({ state: 'hidden' });
    await page
      .locator('[data-action="' + key + '"]:visible')
      .first()
      [touch ? 'tap' : 'click']();
  }
  const tick = () =>
    page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  const sample = async label => {
    await tick();
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage');
    const counts = await page.evaluate(() => window.resources);
    const entry = { touch, label, counts, usedSize, backingStorageSize };
    samples.push(entry);
    console.log(label, touch ? 'touch' : 'desktop', JSON.stringify(counts), (usedSize / 1e6).toFixed(2), 'MB JS');
    return counts;
  };
  await page.goto(site.url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => performance.getEntriesByName('riders-ready').length);
  await sample('start');
  await action('free');
  const rounds = [];
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < 11; i++) {
      await action('rider-' + i);
      await visible('[data-action=rider-' + i + '][aria-pressed=true]');
    }
    await action('armed');
    await action('spar');
    await visible('#hud[data-kind=bout]');
    await page.keyboard.down('t');
    await visible('[data-screen=result]');
    await page.keyboard.up('t');
    await action('inspect');
    await visible('[data-screen=review]');
    assert.equal(await page.locator('[data-action=toggle]').textContent(), 'Play');
    const stopped = await page.locator('.timeline input').inputValue();
    await page.waitForTimeout(172);
    assert.equal(await page.locator('.timeline input').inputValue(), stopped);
    await action('back');
    await action('free');
    await visible('[data-screen=picker]');
    rounds.push(await sample('loop-' + (pass + 1)));
  }
  const record = await page.evaluate(() => JSON.parse(localStorage.getItem('the-challenges.v1')).record);
  assert.equal(record.played, 3);
  assert.deepEqual(errors, []);
  // Compare like scenes once every character has been shown at least once.
  for (const [name, count] of Object.entries(rounds[2])) {
    assert.ok(count <= rounds[1][name] + 1, name + ' allocations increased on the third identical loop');
  }
  await page.close();
}
try {
  await cycle(false);
  await cycle(true);
} finally {
  writeFileSync(
    out + '/allocation.json',
    JSON.stringify({ url: site.url, version: browser.version(), samples, errors }, null, 2) + '\n'
  );
  await browser.close();
  site.server?.close();
}
