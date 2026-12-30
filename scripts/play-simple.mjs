import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const out = 'showcase/simple';
mkdirSync(out, { recursive: true });
const site = await serve();
const errors = [];
let browser;

async function play(touch) {
  const viewport = touch ? { width: 667, height: 375 } : { width: 1280, height: 720 };
  const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch });
  page.setDefaultTimeout(18000);
  page.on('pageerror', e => errors.push(e.message));
  const button = name => page.locator('[data-action=' + name + ']:visible').first();
  const pad = name => page.locator('[data-pad=' + name + ']:visible');
  const choose = async name => {
    await page.locator('#loader').waitFor({ state: 'hidden' });
    if (touch) await button(name).tap();
    else await button(name).click();
  };
  const cue = text => page.locator('#hud:not([hidden]) #htip').filter({ hasText: text }).waitFor();
  const shot = name => page.screenshot({ path: out + '/' + (touch ? 'touch-' : 'keys-') + name + '.jpg', quality: 92 });
  const cdp = await page.context().newCDPSession(page);
  const keys = { guard: 'Shift', strike: 'j' };
  const hold = async action => {
    if (!touch) return page.keyboard.down(keys[action]);
    const rect = await pad(action).boundingBox();
    assert.ok(rect);
    const touchPoints = [{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
  };
  const release = action =>
    touch
      ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      : page.keyboard.up(keys[action]);
  const result = () => page.locator('[data-screen=result] h2').waitFor();
  const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('the-challenges.v1')));
  if (!touch)
    await page.addInitScript(() => {
      const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
      const controller = { index: 0, connected: true, axes: [0, 0, 0, 0], buttons };
      Object.defineProperty(navigator, 'getGamepads', { value: () => [controller] });
    });
  await page.goto(site.url);
  await choose('instructions');
  await page.waitForTimeout(430);
  await shot('help');
  await choose('back');
  await choose('free');
  await choose('armed');
  await choose('spar');
  await cue(/attack/);
  if (touch) {
    assert.equal(await pad('clinch').count(), 0);
    assert.equal(await pad('draw').count(), 1);
  }
  await shot('ready');
  await cue(/block|sidestep/);
  await page.waitForTimeout(235);
  await hold('guard');
  await shot('block');
  await cue(/counter/);
  await page.waitForTimeout(280);
  await release('guard');
  await hold('strike');
  await cue(/pin/);
  await page.locator('#meter:visible').waitFor();
  await page.waitForTimeout(560);
  if (touch) {
    assert.equal(await pad('draw').count(), 0);
    assert.equal(await pad('toss').count(), 0);
  }
  await shot('pin');
  await result();
  await release('strike');
  assert.equal((await save()).record.won, 1);
  console.log(touch ? 'Touch' : 'Keyboard', 'won a free bout with just Guard and Strike.');
  await choose('retry');
  await cue(/escape/);
  await page.waitForTimeout(1150);
  await hold('guard');
  await shot('escape');
  await cue(/feet/);
  await release('guard');
  if (touch) {
    await pad('draw').waitFor();
    await choose('retry');
    await cue(/attack/);
    await pad('draw').tap();
    await pad('toss').waitFor();
    assert.equal(await pad('draw').count(), 0);
    await page.waitForTimeout(320);
    await pad('toss').tap();
    await page.waitForFunction(() => document.querySelectorAll('#steel i').length === 2, null, { timeout: 1900 });
    await pad('draw').waitFor();
    console.log('Touch hid the blade controls during the hold and drew and threw a dagger on the rematch.');
  }
  await choose('pause');
  await choose('set-simple');
  await choose('back');
  await page.locator('#hud:not(.simple):visible').waitFor();
  if (touch) assert.equal(await pad('clinch').count(), 1);
  await choose('pause');
  await choose('set-simple');
  await choose('back');
  await page.locator('#hud.simple:visible').waitFor();
  await choose('pause');
  await choose('home');
  await choose('training');
  await choose('lesson-rush');
  await cue(/defend|sidestep/);
  await hold('guard');
  await cue(/counter/);
  await release('guard');
  await hold('strike');
  await result();
  await release('strike');
  assert.ok((await save()).record.lessons.includes('rush'));
  assert.equal((await save()).record.played, 1);
  console.log('Escaped a grip, switched styles mid-fight and completed Training.');
  if (!touch) {
    const setPad = indices =>
      page.evaluate(keys => {
        navigator.getGamepads()[0].buttons.forEach((button, i) => {
          button.pressed = keys.includes(i);
          button.value = Number(button.pressed);
        });
      }, indices);
    await choose('retry');
    await cue(/defend/);
    await setPad([6]);
    await cue(/LT/);
    await cue(/counter/);
    await setPad([2]);
    await cue(/X.*pin/);
    await result();
    await setPad([]);
    await choose('retry');
    await cue(/defend/);
    await page.mouse.move(viewport.width / 2, viewport.height / 2);
    await page.mouse.down({ button: 'right' });
    await cue(/counter/);
    await page.mouse.down({ button: 'left' });
    await page.waitForTimeout(100);
    await page.mouse.up({ button: 'right' });
    await cue(/pin/);
    await result();
    await page.mouse.up({ button: 'left' });
    assert.match(await page.locator('#screen').innerText(), /well read/i);
    console.log('Completed the rush with a simulated controller and with overlapping mouse buttons.');
  }
  await page.close();
}

try {
  browser = await chromium.launch({ channel: 'chrome' });
  await play(true);
  await play(false);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  site.server.close();
}
