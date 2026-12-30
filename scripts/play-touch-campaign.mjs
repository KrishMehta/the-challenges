import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';

import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const external = process.argv.find(a => a.startsWith('https://'));
const site = external ? { url: external } : await serve();
const { url } = site;
const out = 'showcase/phone-' + new URL(url).hostname;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const landscape = { width: 844, height: 390 };
const page = await browser.newPage({ viewport: landscape, isMobile: true, deviceScaleFactor: 2, hasTouch: true });
page.setDefaultTimeout(24000);
const client = await page.context().newCDPSession(page);
const errors = [],
  checks = [],
  shots = [];
page.on('pageerror', e => errors.push(e.message));
page.on('response', resp => {
  if (!resp.ok() && resp.status() !== 304) errors.push(resp.url() + ' ' + resp.status());
});
const wait = n => page.waitForTimeout(Math.max(0, n));
const action = key => page.locator('[data-action=' + key + ']:visible').first();
const click = async key => {
  await page.locator('#loader').waitFor({ state: 'hidden' });
  await action(key).tap();
};
const shot = async (name, ms = 300) => {
  await wait(ms);
  await page.screenshot({ path: out + '/' + name + '.jpg', quality: 92, scale: 'css' });
  shots.push(name);
};
function pass(s) {
  checks.push(s);
  console.log(s);
}
const ready = async (kind = 'bout') => {
  await page.waitForFunction(kind => {
    const hud = document.querySelector('#hud');
    return !hud.hidden && hud.dataset.kind === kind && document.querySelector('#loader').hidden;
  }, kind);
  const t = Date.now();
  return ms => wait(ms + t - Date.now());
};
const point = async (key, x = 0.5, y = 0.5) => {
  const rect = await page.locator('[data-pad=' + key + ']').boundingBox();
  assert.ok(rect, key);
  return {
    x: Math.round(rect.x + rect.width * x),
    y: Math.round(rect.y + rect.height * y),
    radiusX: 5,
    radiusY: 5,
    id: key === 'stick' ? 1 : 2
  };
};
const up = () => point('stick', 0.5, 0.082),
  right = () => point('stick', 0.94, 0.5);
const touch = (...touchPoints) =>
  client.send('Input.dispatchTouchEvent', { type: touchPoints.length ? 'touchStart' : 'touchEnd', touchPoints });
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('the-challenges.v1')).campaign);
const watch = async name => {
  const node = page.locator('body[data-screen=result] h2');
  await node.waitFor();
  await shot(name);
  const text = (await page.locator('#screen').innerText()).replaceAll('\n', ' ');
  pass(name + ' / ' + text);
  return text;
};
const walk = async () => {
  await ready('walk');
  await touch(await up());
  const tick = await ready();
  await touch();
  return tick;
};
const receipt = { url, browser: browser.version(), emulated: true, landscape, checks, shots, errors };
try {
  const res = await page.goto(url, { waitUntil: 'domcontentloaded' });
  assert.equal(res.status(), 200);
  assert.equal(page.url(), url);
  await click('settings');
  await click('set-simple');
  await click('back');
  await click('continue');
  await walk();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.rotate:visible').waitFor();
  await shot('rotation');
  await wait(2150);
  await page.setViewportSize(landscape);
  await page.locator('.rotate').waitFor({ state: 'hidden' });
  await shot('assessment');
  assert.match(await page.locator('#htitle').innerText(), /assessment/i);
  pass('Rotated mid-assessment and returned to an active bout.');
  // Let Imogen finish a real exchange to reach the recovery branch.
  const first = await watch('lost');
  assert.match(first, /Imogen wins/i);
  await click('next');
  await action('rhiannon').waitFor();
  await shot('infirmary');
  assert.match(await page.locator('#screen').innerText(), /infirmary/i);
  await click('rhiannon');
  await click('partner');
  let tick = await ready();
  const guard = await point('guard');
  await tick(2020);
  await touch(guard);
  await tick(2590);
  await touch();
  assert.match(await watch('rhiannon'), /Well read/i);
  await click('leave');
  await click('partner');
  await ready();
  await page.locator('#htip').filter({ hasText: 'Bridge' }).waitFor();
  await wait(235);
  await touch(await right(), await point('guard'));
  await wait(300);
  await touch();
  await wait(104);
  await touch(await right(), await point('evade'));
  await wait(236);
  await touch();
  assert.match(await watch('sawyer'), /Well read/i);
  await click('leave');
  await action('sneak').waitFor();
  await shot('book');
  // Hold the stick until the new menu has appeared underneath the thumb.
  await click('sneak');
  await ready('sneak');
  await touch(await up());
  await action('recover').waitFor();
  await touch();
  assert.equal((await saved()).night.list, 'missed');
  await shot('caught');
  assert.equal((await saved()).at, 'plan', 'Lifting the stick must not press End the night');
  assert.deepEqual((await saved()).night.spent, []);
  pass('Lost the list under the lantern. Recovery and the bout remained available.');
  await click('recover');
  await click('dawn');
  await click('enter');
  tick = await ready();
  await tick(1580);
  await touch(await right(), await point('evade'));
  await tick(1730);
  await touch();
  await tick(1970);
  const grip = await point('clinch');
  const steer = await right();
  await touch(steer, grip);
  await wait(1500);
  await shot('rush', 50);
  for (let n = 0; n < 100; n++) {
    const hint = await page.locator('#htip').textContent();
    if (!hint.includes('Follow')) break;
    if (hint.includes('←')) {
      await wait(160);
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [await point('stick', 0.06, 0.5), grip]
      });
      break;
    }
    await wait(50);
  }
  await wait(1430);
  await touch();
  assert.match(await watch('bram'), /Violet wins/i);
  await click('next');
  await click('sneak');
  await ready('sneak');
  await touch(await up(), await point('guard'));
  await page.locator('#htask').filter({ hasText: 'ledger is open' }).waitFor();
  await touch();
  await page.locator('[data-pad=clinch]').tap();
  await action('scout').waitFor();
  await shot('ledger');
  assert.equal((await saved()).night.list, 'found');
  await click('scout');
  await ready('watch');
  await shot('scout', 1820);
  await click('unclear');
  // A mistaken read still costs one turn. Reloading cannot recover it.
  await action('dawn').waitFor();
  const checkpoint = await saved();
  assert.equal(checkpoint.night.studied, false);
  assert.deepEqual(checkpoint.night.spent, ['scout']);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await click('continue');
  await action('dawn').waitFor();
  assert.deepEqual(await saved(), checkpoint);
  pass('Read the second list, chose the wrong tell and recovered that same checkpoint after refresh.');
  await click('dawn');
  await click('enter');
  await ready();
  await page.locator('[data-pad=draw]').tap();
  await page.locator('#steel .drawn').waitFor();
  await wait(245);
  await page.locator('[data-pad=toss]').tap();
  await page.waitForFunction(() => document.querySelectorAll('#steel i').length === 2);
  await shot('thrown');
  await touch(await point('tap'));
  await wait(754);
  await touch();
  assert.match(await watch('nessa'), /You yielded/i);
  await click('next');
  await click('skipped');
  await click('dawn');
  await click('enter');
  await ready();
  await wait(1420);
  await touch(await point('guard'));
  await wait(870);
  await touch();
  await watch('calder');
  await click('next');
  await click('skipped');
  await click('dawn');
  await ready('walk');
  await shot('substitute', 4150);
  await walk();
  // Wait through the releases. Prove the last escape with empty hands.
  for (const left of [2, 1, 0]) {
    await page.waitForFunction(n => document.querySelectorAll('#steel i').length === n, left, { timeout: 38000 });
    await shot('remaining-' + left);
    pass('Xaden took one dagger. Violet has ' + left + ' left.');
  }
  await page.locator('#htip').filter({ hasText: 'Bridge' }).waitFor();
  await wait(280);
  await touch(await right(), await point('guard'));
  await wait(320);
  await touch();
  await wait(100);
  await touch(await right(), await point('evade'));
  await wait(254);
  await touch();
  const escaped = await watch('escaped');
  assert.match(escaped, /hold escaped/i);
  assert.match(escaped, /took all three daggers/i);
  await click('next');
  await click('gate');
  await ready('outside');
  await touch(await up());
  await shot('course', 4080);
  await touch();
  await action('revisit').waitFor();
  await shot('results');
  const campaign = await saved();
  assert.equal(campaign.at, 'done');
  assert.equal(campaign.history.length, 5);
  assert.equal(campaign.history[4].stats.lost, 3);
  assert.equal(campaign.history[4].cause, 'escape');
  receipt.campaign = campaign;
  await click('free');
  await click('spar');
  await ready();
  await click('pause');
  await click('home');
  await click('continue');
  await action('revisit').waitFor();
  assert.deepEqual(await saved(), campaign);
  assert.equal(page.url(), url);
  assert.deepEqual(errors, []);
  pass('Campaign finished by escaping unarmed. The results persisted through free sparring.');
} catch (e) {
  console.log((await page.locator('body').innerText()).slice(0, 620));
  await shot('failure');
  throw e;
} finally {
  await browser.close();
  site.server?.close();
  writeFileSync(out + '/run.json', JSON.stringify(receipt, null, 2) + '\n');
}
