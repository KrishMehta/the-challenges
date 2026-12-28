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
  if (scenario === 'limited') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 75,
      downloadThroughput: 1e6,
      uploadThroughput: 3e5
    });
  }
  const shot = name => page.screenshot({ path: out + '/' + tag + '-' + name + '.jpg', quality: 95, scale: 'css' });
  const response = await page.goto(site.url, { waitUntil: 'domcontentloaded' });
  assert.equal(response.status(), 200);
  assert.equal(page.url(), site.url);
  const mark = key => page.waitForFunction(name => !!performance.getEntriesByName(name).length, key);
  await mark('hall-ready');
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
  console.log(tag, JSON.stringify(result));
  assert.deepEqual(errors, []);
  assert.equal(result.gl, 0);
  assert.deepEqual(result.duplicates, []);
  if (result.atlas) assert.ok(result.milestones['hall-refined'] > result.milestones['hall-ready']);
  if (scenario === 'limited' && !external) assert.ok(result.atlas);
  await page.close();
}
try {
  for (const profile of ['desktop', 'touch']) {
    await open(profile, 'full');
    await open(profile, 'limited');
  }
} finally {
  writeFileSync(out + '/startup.json', JSON.stringify({ url: site.url, reports }, null, 2) + '\n');
  await browser.close();
  site.server?.close();
}
