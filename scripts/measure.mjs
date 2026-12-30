import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';

import { serve } from './serve.mjs';

const args = process.argv.slice(2);
const external = args.find(a => a.startsWith('https://'));
const engine = ['webkit', 'firefox', 'chromium'].find(name => args.includes('--' + name)) ?? 'chrome';
const cpu = args.includes('--slow-cpu') ? 4 : 1;
const driver = await import(process.env.PW_MODULE || 'playwright');
const kind = engine === 'chrome' ? driver.chromium : driver[engine];
const site = external ? { url: external } : await serve();
const round = n => Math.round(n * 10) / 10;

function stats(samples) {
  const ordered = [...samples].sort((a, b) => a - b);
  const duration = samples.reduce((a, b) => a + b, 0);
  assert.ok(samples.length > 90, 'insufficient visible frames');
  const percentile = p => round(ordered[Math.ceil(ordered.length * p) - 1]);
  return {
    frames: samples.length,
    seconds: round(duration / 1000),
    fps: round((samples.length * 1000) / duration),
    p50: percentile(0.5),
    p95: percentile(0.95),
    p99: percentile(0.99),
    max: percentile(1),
    over34ms: samples.filter(n => n > 34).length
  };
}

async function measure(browser, touch) {
  const viewport = touch ? { width: 844, height: 390 } : { width: 1440, height: 900 };
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    deviceScaleFactor: touch ? 2 : 1,
    ...(engine !== 'firefox' ? { isMobile: touch } : {})
  });
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => {
    if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url());
  });
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 150));
  });
  const profile = touch ? 'touch-emulation' : 'desktop';
  const name =
    'showcase/measure/' +
    new URL(site.url).hostname +
    '-' +
    engine +
    '-' +
    profile +
    (cpu > 1 ? '-cpu' + cpu : '') +
    (args.includes('--limited') ? '-limited' : '');
  const click = a =>
    page
      .locator('[data-action="' + a + '"]:visible')
      .first()
      [touch ? 'tap' : 'click']();
  const wait = n => page.waitForTimeout(n);
  // Only count intervals contained wholly within an active scene.
  await page.addInitScript(() => {
    let last = 0,
      prev = '';
    window.samples = {};
    function frame(t) {
      const state =
        !document.hidden && document.querySelector('#loader')?.hidden
          ? document.body?.dataset.screen === 'play'
            ? document.querySelector('#hud')?.dataset.kind
            : document.body?.dataset.screen
          : '';
      if (state && prev === state) (window.samples[state] ??= []).push(t - last);
      prev = state;
      last = t;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  if (cpu > 1) {
    const client = await context.newCDPSession(page);
    await client.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  }
  if (args.includes('--limited')) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 75,
      downloadThroughput: 1000000,
      uploadThroughput: 300000
    });
  }
  try {
    const response = await page.goto(site.url, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200);
    assert.equal(page.url(), site.url);
    await page.locator('[data-action="continue"]:visible').waitFor();
    const summary = await page.evaluate(async () => {
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const canvas = document.querySelector('canvas');
      const gl = canvas.getContext('webgl2'),
        ext = gl.getExtension('WEBGL_debug_renderer_info');
      const ready = performance.getEntriesByName('hall-ready')[0].startTime;
      const resources = performance
        .getEntriesByType('resource')
        .filter(r => /^https?:/.test(r.name) && r.responseEnd <= ready);
      const [nav] = performance.getEntriesByType('navigation');
      const sum = field => [nav, ...resources].reduce((s, r) => s + (r[field] || 0), 0);
      return {
        ready,
        beforeSecondPaint: performance.now(),
        firstByte: nav.responseStart,
        requests: 1 + resources.length,
        networkBytes: sum('transferSize'),
        encodedBytes: sum('encodedBodySize'),
        renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        backing: [canvas.width, canvas.height],
        dpr: devicePixelRatio
      };
    });
    for (const k of ['ready', 'beforeSecondPaint', 'firstByte']) summary[k] = round(summary[k]);
    console.log(engine, profile, 'fresh context', JSON.stringify(summary));
    await wait(cpu > 1 ? 6000 : 3100);
    const start = Date.now();
    await click('free');
    await click('armed');
    await click('spar');
    await page.locator('#hud[data-kind="bout"]:visible').waitFor();
    summary.menuToSpar = Date.now() - start;
    const pad = key => page.locator('[data-pad="' + key + '"]').tap();
    for (let round = 0; round < 2; round++) {
      if (round) {
        await click('retry');
        await page.locator('#hud[data-kind="bout"]:visible').waitFor();
      }
      await wait(160);
      if (touch) await pad(round ? 'guard' : 'draw');
      else await page.keyboard.press(round ? 'Shift' : 'q');
      await wait(580);
      if (touch) await pad(round ? 'strike' : 'toss');
      else await page.keyboard.press(round ? 'j' : 'g');
      await wait(4100);
    }
    const { samples, backing, riders } = await page.evaluate(() => ({
      riders: performance.getEntriesByName('riders-ready')[0]?.startTime,
      samples: window.samples,
      backing: [document.querySelector('canvas').width, document.querySelector('canvas').height]
    }));
    if (riders) summary.heroes = round(riders);
    const home = stats(samples.home),
      bout = stats(samples.bout);
    console.log(
      engine,
      profile,
      'heroes',
      summary.heroes,
      'menu',
      JSON.stringify(home),
      'sparring',
      JSON.stringify(bout),
      'buffer',
      backing
    );
    await page.screenshot({ path: name + '.jpg', quality: 90, scale: 'css' });
    const metrics = {
      url: site.url,
      measured: new Date().toISOString(),
      cpuSlowdown: cpu,
      limited: args.includes('--limited'),
      engine,
      version: browser.version(),
      profile,
      viewport,
      summary,
      home,
      bout,
      backing,
      errors
    };
    writeFileSync(name + '.json', JSON.stringify({ ...metrics, samples }, null, 2));
    assert.deepEqual(errors, []);
  } catch (e) {
    await page.screenshot({ path: name + '-failure.jpg', quality: 92, scale: 'css' }).catch(() => {});
    console.error(
      errors,
      await page
        .locator('body')
        .innerText()
        .catch(() => '')
    );
    throw e;
  } finally {
    await context.close();
  }
}

mkdirSync('showcase/measure', { recursive: true });
const browser = await kind.launch({
  ...(engine === 'chrome' ? { channel: 'chrome' } : {}),
  headless: !args.includes('--visible')
});
try {
  if (!args.includes('--touch')) await measure(browser, false);
  if (!args.includes('--desktop')) await measure(browser, true);
} finally {
  site.server?.close();
  await browser.close();
}
