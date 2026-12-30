import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const external = process.argv.find(a => a.startsWith('https://'));
const site = external ? { url: external } : await serve();
const out = 'showcase/sparring-' + new URL(site.url).hostname;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(18000);
const errors = [],
  checks = [];
const log = line => {
  checks.push(line);
  console.log(line);
};
page.on('pageerror', e => errors.push(e.message));
page.on('response', r => {
  if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url());
});
page.on('console', m => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 160));
});
const wait = t => page.waitForTimeout(Math.max(t, 0));
const action = key => page.locator('[data-action="' + key + '"]:visible').first();
async function click(key) {
  await page.locator('#loader').waitFor({ state: 'hidden' });
  await action(key).click();
}
const body = () => page.locator('body').innerText();
const screen = pageName => page.locator('[data-screen="' + pageName + '"]').waitFor();
async function snap(name, delay = 140) {
  await wait(delay);
  await page.screenshot({ path: out + '/' + name + '.jpg', quality: 91 });
}
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('the-challenges.v1')));
const key = page.keyboard;
const mouse = page.mouse;
async function ready() {
  await page.locator('#hud[data-kind=bout]:visible').waitFor();
  const start = Date.now();
  return t => wait(t + start - Date.now());
}
async function lesson(name, time) {
  await click('training');
  await click('lesson-' + name);
  const tick = await ready();
  await tick(time);
  await mouse.down({ button: 'right' });
  await wait(465);
  await mouse.up({ button: 'right' });
  await snap(name, 70);
  await screen('result');
  await snap(name + '-report', 320);
  assert.ok((await body()).includes('Well read'), await body());
  assert.ok((await saved()).record.lessons.includes(name));
  if (name === 'disarm') {
    const prior = await saved();
    await click('inspect');
    await screen('review');
    const slider = page.locator('.timeline input');
    await wait(270);
    await key.press('Space');
    assert.equal(await action('toggle').textContent(), 'Play');
    const start = Number(await slider.inputValue());
    assert.ok(start > 0);
    await key.press('Period');
    assert.equal(Number(await slider.inputValue()), start + 1);
    await key.press('Comma');
    assert.equal(Number(await slider.inputValue()), start);
    const bar = await slider.boundingBox();
    await mouse.click(bar.x + 0.68 * bar.width, bar.y + bar.height / 2);
    assert.ok(Number(await slider.inputValue()) > start);
    await mouse.move(840, 425);
    await mouse.down();
    await mouse.move(956, 425, { steps: 10 });
    await mouse.up();
    await mouse.wheel(0, -120);
    await snap('exchange');
    const position = await slider.inputValue();
    await mouse.click(583, 105);
    assert.match(await page.locator('#subject').textContent(), /Violet · head/);
    await snap('face');
    const pending = page.waitForEvent('download');
    await click('capture');
    const file = await pending;
    assert.equal(file.suggestedFilename(), 'the-challenges-' + position + '.png');
    await file.saveAs(out + '/face.png');
    const image = readFileSync(out + '/face.png');
    assert.equal(image.toString('ascii', 1, 4), 'PNG');
    assert.ok(image.length > 60000);
    const [width, height] = await page.locator('canvas').evaluate(c => [c.width, c.height]);
    assert.equal(image.readUInt32BE(16), width);
    assert.equal(image.readUInt32BE(20), height);
    await key.press('c');
    assert.match(await page.locator('#subject').textContent(), /left hand/);
    await key.press('Period');
    await key.press('Comma');
    assert.equal(await slider.inputValue(), position);
    await snap('hand');
    await click('center');
    assert.equal(await page.locator('#subject').textContent(), '');
    log('Tracked the face and hand through a rewind. Saved a clean ' + width + ' × ' + height + ' frame.');
    await click('speed');
    await click('speed');
    await key.press('r');
    await action('toggle').filter({ hasText: 'Replay' }).waitFor();
    await key.press('Escape');
    await screen('result');
    assert.deepEqual(await saved(), prior);
    log('Rewound the disarm one tick, orbited, zoomed, replayed to the end and restored the result.');
  }
  await click('home');
  log('Mouse guard completed ' + name);
}
try {
  const res = await page.goto(site.url, { waitUntil: 'domcontentloaded' });
  assert.equal(res.status(), 200);
  assert.equal(page.url(), site.url);
  assert.equal(res.request().redirectedFrom(), null);
  await action('continue').waitFor();
  await click('settings');
  await click('set-simple');
  assert.equal((await saved()).settings.simple, false);
  await click('set-motion');
  await click('set-difficulty');
  await click('set-difficulty');
  assert.equal((await saved()).settings.difficulty, 0);
  await click('set-difficulty');
  await click('set-quality');
  await click('set-quality');
  await click('set-quality');
  await snap('options', 300);
  await page.reload();
  await action('continue').waitFor();
  assert.equal((await saved()).settings.motion, true);
  assert.equal((await saved()).settings.quality, 'low');
  assert.equal(await page.locator('body').getAttribute('data-reduced'), 'true');
  await click('settings');
  await click('set-motion');
  await click('set-quality');
  await click('back');
  log('Stored motion, quality and difficulty. Refresh stayed at ' + page.url());
  await click('training');
  for (const [index, name] of ['rush', 'guard', 'escape', 'disarm'].entries()) {
    if (index) await key.press('ArrowDown');
    const title = await action('lesson-' + name).textContent();
    await page.waitForFunction(expected => document.getElementById('demo-name')?.textContent === expected, title);
    await snap('demo-' + name, 960);
  }
  await key.press('ArrowUp');
  await key.press('ArrowUp');
  await key.press('Escape');
  await screen('home');
  assert.deepEqual((await saved()).record.lessons, []);
  log('Selected all four live demonstrations and left Training without recording a lesson.');
  await lesson('guard', 2010);
  await lesson('disarm', 2760);
  await click('free');
  const people = [];
  for (let i = 0; i < 11; i++) {
    const button = action('rider-' + i);
    await click('rider-' + i);
    await page.locator('[data-action="rider-' + i + '"][aria-pressed=true]:visible').waitFor();
    const name = await button.getAttribute('aria-label');
    assert.equal(await page.locator('.picker h3').textContent(), name);
    people.push(name);
    if (i === 8) {
      await mouse.move(1030, 348);
      await mouse.down();
      await mouse.move(1240, 366, { steps: 10 });
      await mouse.up();
      await mouse.wheel(0, -345);
      await snap('orbit', 360);
    }
    if (i === 9) await mouse.wheel(0, 390);
    await snap('rider-' + String(i).padStart(2, '0'), 286);
  }
  assert.equal(new Set(people).size, 11);
  assert.ok(
    await page
      .locator('.portraits img')
      .evaluateAll(images => images.length === 11 && images.every(im => im.complete && im.naturalWidth))
  );
  log('Loaded all 11 portraits and rider models. ' + people.join(', '));
  await click('rider-0');
  await click('seat-opponent');
  await click('rider-8');
  await click('armed');
  await click('spar');
  await ready();
  await key.press('q');
  await page.locator('#steel .drawn').waitFor();
  await snap('draw');
  await key.press('c');
  await snap('first', 185);
  await key.press('g');
  await page.waitForFunction(() => document.querySelectorAll('#steel i').length === 2, null, { timeout: 2500 });
  await snap('throw', 85);
  await key.press('Escape');
  await screen('pause');
  await snap('pause', 330);
  await click('back');
  await key.press('c');
  await key.press('r');
  await wait(300);
  await ready();
  assert.equal(await page.locator('#steel i').count(), 3);
  log('Draw, first-person throw, pause, resume and immediate reset restored all three blades.');
  for (let i = 0; i < 6; i++) {
    const tick = await ready();
    if (i === 0) {
      await mouse.click(650, 410);
      await tick(340);
      await key.press('f');
      await tick(640);
      await key.press('l');
      await snap('power', 387);
    }
    await key.down('t');
    await wait(695);
    await key.up('t');
    await screen('result');
    assert.match(await body(), /You yielded/);
    if (i === 5) await snap('rematch', 340);
    assert.equal((await saved()).record.played, i + 1);
    if (i < 5) await click('retry');
  }
  await click('free');
  await click('seat-opponent');
  await click('rider-0');
  await click('bare');
  await click('spar');
  await ready();
  await snap('mirror', 500);
  assert.equal(await page.locator('#steel i').count(), 0);
  assert.equal(await page.locator('#hyou').innerText(), await page.locator('#hother').innerText());
  assert.equal((await saved()).campaign, null);
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), ['the-challenges.v1']);
  log('Six tap-outs including five rematches, unarmed mirror bout and isolated storage passed.');
  assert.deepEqual(errors, []);
} catch (e) {
  await snap('failure', 20).catch(() => {});
  console.error(await body(), errors);
  throw e;
} finally {
  writeFileSync(out + '/report.json', JSON.stringify({ url: site.url, checks, errors }, null, 2) + '\n');
  await browser.close();
  site.server?.close();
}
