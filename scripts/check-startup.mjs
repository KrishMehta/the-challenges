import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

import { serve } from './serve.mjs';

const external = process.argv.find(a => a.startsWith('https://'));
const site = external ? { url: external } : await serve();
const out = 'showcase/startup-' + new URL(site.url).hostname;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const reports = [];

async function open(profile, scenario) {
  const touch = profile === 'touch';
  const tag = profile + '-' + scenario;
  const enter = scenario === 'enter';
  const viewport = touch ? { width: 844, height: 390 } : { width: 1440, height: 900 };
  const page = await browser.newPage({ viewport, isMobile: touch, hasTouch: touch, deviceScaleFactor: touch ? 2 : 1 });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => {
    if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url());
  });
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text().slice(0, 190));
  });
  const cdp = await page.context().newCDPSession(page);
  if (scenario !== 'full') {
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 75,
      downloadThroughput: 1e6,
      uploadThroughput: 3e5
    });
  }
  if (enter) {
    await page.addInitScript(() => {
      window.intervals = { walk: [], bout: [] };
      let last = 0;
      let previous;
      function sample(t) {
        const hud = document.getElementById('hud');
        const scene = document.getElementById('loader')?.hidden && !hud?.hidden && hud?.dataset.kind;
        if (scene === previous && window.intervals[scene]) window.intervals[scene].push(t - last);
        previous = scene;
        last = t;
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
  }
  const shot = name => page.screenshot({ path: out + '/' + tag + '-' + name + '.jpg', quality: 95, scale: 'css' });
  const response = await page.goto(site.url, { waitUntil: 'domcontentloaded' });
  assert.equal(response.status(), 200);
  assert.equal(page.url(), site.url);
  const mark = key => page.waitForFunction(name => !!performance.getEntriesByName(name).length, key);
  await mark('hall-ready');
  if (enter) {
    // Walk straight onto XI on a fresh profile. Keep the loading intervals
    // separate from the time spent drawing each of the two playable scenes.
    const ready = async kind => {
      await page.waitForFunction(name => {
        const hud = document.getElementById('hud');
        return document.getElementById('loader').hidden && !hud.hidden && hud.dataset.kind === name;
      }, kind);
      await page.evaluate(name => performance.mark(name), kind);
    };
    await page.waitForTimeout(400);
    await page.evaluate(() => performance.mark('begin'));
    await page.locator('[data-action=continue]').tap();
    await ready('walk');
    const rect = await page.locator('[data-pad=stick]').boundingBox();
    const finger = { x: rect.x + rect.width / 2, y: rect.y + 0.08 * rect.height, id: 1 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] });
    await page.waitForTimeout(745);
    await shot('walk');
    await ready('bout');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(490);
    await shot('assessment');
    await page.waitForTimeout(2510);
  }
  if (scenario === 'limited') {
    await page.waitForTimeout(635);
    await shot('preview');
  }
  await mark('riders-ready');
  await page.waitForTimeout(530);
  await shot('detailed');
  const result = await page.evaluate(() => {
    const milestones = Object.fromEntries(
      performance.getEntriesByType('mark').map(r => [r.name, Math.round(r.startTime)])
    );
    const resources = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')];
    const files = resources.filter(r => r.name.includes('/rider/') && r.transferSize > 0).map(r => r.name);
    return {
      milestones,
      intervals: window.intervals,
      requests: resources.length,
      duplicates: files.filter((name, i) => files.indexOf(name) !== i),
      atlas: resources.some(r => r.name.endsWith('/hall/hall.webp')),
      menuBytes: resources
        .filter(r => r.responseEnd <= milestones['hall-ready'])
        .reduce((a, r) => a + r.transferSize, 0),
      bytes: resources.reduce((a, r) => a + r.transferSize, 0),
      gl: document.querySelector('canvas').getContext('webgl2').getError()
    };
  });
  const report = { profile, scenario, version: browser.version(), ...result, errors };
  reports.push(report);
  const { intervals, ...summary } = result;
  console.log(tag, JSON.stringify(summary));
  if (intervals)
    for (const [scene, times] of Object.entries(intervals))
      console.log(scene, times.length, 'frames. Longest interval', Math.round(Math.max(...times)), 'ms');
  assert.deepEqual(errors, []);
  assert.equal(result.gl, 0);
  assert.deepEqual(result.duplicates, []);
  if (result.atlas) assert.ok(result.milestones['hall-refined'] > result.milestones['hall-ready']);
  if (scenario === 'limited' && !external) assert.ok(result.atlas);
  if (enter) {
    const { begin, walk, bout } = result.milestones;
    assert.ok(walk > begin && bout > walk);
    assert.ok(result.intervals.walk.length > 50 && result.intervals.bout.length > 25);
    if (result.atlas) {
      const m = result.milestones;
      assert.ok(m['faces-ready'] > m['hall-ready'] && m['faces-ready'] < m['riders-ready']);
      assert.ok(walk < m['riders-ready']);
    }
  }
  await page.close();
}
try {
  for (const profile of ['desktop', 'touch']) {
    await open(profile, 'full');
    await open(profile, 'limited');
  }
  await open('touch', 'enter');
} finally {
  writeFileSync(out + '/startup.json', JSON.stringify({ url: site.url, reports }, null, 2) + '\n');
  await browser.close();
  site.server?.close();
}
