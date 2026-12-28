import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve } from './serve.mjs';

const args = process.argv.slice(2);
const driver = await import(process.env.PW_MODULE || 'playwright');
const external = args.find(a => a.startsWith('https://'));
const site = external ? { url: external } : await serve();
const directory = 'showcase/checks-' + new URL(site.url).hostname;
mkdirSync(directory, { recursive: true });
const reports = [];

async function inspect(engine, touch, direct = false) {
  const browser = await driver[engine].launch(engine === 'chromium' ? { channel: 'chrome' } : {});
  const dimensions = touch ? { width: 844, height: 390 } : { width: 1536, height: 864 };
  const tag = [engine, touch ? 'touch' : 'desktop', direct ? 'fallback' : 'native'].join('-');
  const errors = [];
  try {
    const page = await browser.newPage({
      viewport: dimensions,
      hasTouch: touch,
      deviceScaleFactor: touch ? 2 : 1,
      ...(touch ? { isMobile: true } : {})
    });
    page.setDefaultTimeout(28000);
    const entry = { tag, version: browser.version(), levels: [], errors };
    reports.push(entry);
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => {
      if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url());
    });
    page.on('console', m => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 320));
    });
    // Simulate an older WebGL 2 implementation. The normal renderer can
    // draw directly to the display even when the HDR buffers are unavailable.
    await page.addInitScript(fallback => {
      const api = WebGL2RenderingContext.prototype;
      const extension = api.getExtension;
      const storage = api.renderbufferStorageMultisample;
      window.allocations = [];
      if (fallback)
        api.getExtension = function (id) {
          if (/^EXT_color_buffer_(half_)?float$/.test(id)) return null;
          return extension.call(this, id);
        };
      api.renderbufferStorageMultisample = function (target, n, format, w, h) {
        if (format === this.RGBA16F) window.allocations.push([n, w, h]);
        return storage.call(this, target, n, format, w, h);
      };
    }, direct);
    const click = async key => {
      await page.locator('#loader').waitFor({ state: 'hidden' });
      const button = page.locator('[data-action="' + key + '"]:visible').first();
      if (touch) await button.tap();
      else await button.click();
    };
    async function check(level) {
      const sample = await page.evaluate(async () => {
        const canvas = document.querySelector('#vista');
        await new Promise(next => requestAnimationFrame(() => requestAnimationFrame(next)));
        const small = document.createElement('canvas');
        small.width = 48;
        small.height = 27;
        const ctx = small.getContext('2d');
        ctx.drawImage(canvas, 0, 0, 48, 27);
        const pixels = ctx.getImageData(0, 0, 48, 27).data;
        let low = 255,
          high = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          const light = Math.round(0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]);
          low = Math.min(low, light);
          high = Math.max(high, light);
        }
        return { width: canvas.width, height: canvas.height, low, high, error: canvas.getContext('webgl2').getError() };
      });
      entry.levels.push({ level, ...sample });
      assert.equal(sample.error, 0, tag + ' WebGL error');
      assert.ok(sample.high - sample.low > 40, tag + ' blank frame on ' + level);
      return [sample.width, sample.height];
    }
    const response = await page.goto(site.url, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200);
    assert.equal(page.url(), site.url);
    await page.waitForFunction(() => performance.getEntriesByName('riders-ready').length > 0);
    const start = await check('initial');
    await click('settings');
    for (const q of ['high', 'medium', 'low', 'auto']) {
      await click('set-quality');
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('the-challenges.v1')).settings.quality);
      assert.equal(saved, q);
      const size = await check(q);
      if (q === 'low') assert.ok(size[0] < start[0]);
      if (q === 'auto') assert.deepEqual(size, start);
    }
    await click('set-motion');
    await click('back');
    await click('free');
    await click('armed');
    await click('spar');
    await page.locator('#hud[data-kind=bout]:visible').waitFor();
    await check('armed');
    await click('view');
    await check('first');
    await click('retry');
    await page.waitForTimeout(460);
    await check('rematch');
    await page.screenshot({ path: directory + '/' + tag + '.jpg', quality: 91, scale: 'css' });
    await click('pause');
    await click('home');
    await page.locator('[data-screen=home]').waitFor();
    await check('return');
    entry.buffers = await page.evaluate(() => window.allocations);
    if (direct) assert.equal(entry.buffers.length, 0);
    assert.deepEqual(errors, []);
    console.log(
      tag,
      entry.version,
      entry.levels.length + ' frames',
      entry.buffers.length ? 'HDR ' + entry.buffers.at(-1).join('×') : 'direct'
    );
  } finally {
    await browser.close();
  }
}
try {
  await inspect('chromium', false);
  await inspect('chromium', true);
  await inspect('chromium', false, true);
  if (args.includes('--all')) {
    await inspect('webkit', true);
    await inspect('webkit', false);
    await inspect('firefox', false);
  }
} finally {
  site.server?.close();
  writeFileSync(directory + '/graphics.json', JSON.stringify(reports, null, 2) + '\n');
}
