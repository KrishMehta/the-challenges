import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';

import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const external = process.argv.find(a => a.startsWith('https://'));
const site = external ? { url: external } : await serve();
const out = 'showcase/inputs-' + new URL(site.url).hostname;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const checks = [];
const errors = [];
function pass(text) {
  checks.push(text);
  console.log(text);
}

function standardPad() {
  const gamepad = {
    index: 0,
    id: 'Emulated standard controller',
    mapping: 'standard',
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false }))
  };
  Object.defineProperty(navigator, 'getGamepads', { value: () => (gamepad.connected ? [gamepad] : []) });
  window.controller = (buttons, axes, connected) => {
    gamepad.axes = axes;
    gamepad.connected = connected;
    for (const [i, b] of gamepad.buttons.entries()) {
      b.pressed = buttons.includes(i);
      b.value = Number(b.pressed);
    }
  };
}

async function play(touch) {
  const viewport = touch ? { width: 667, height: 375 } : { width: 1280, height: 720 };
  const page = await browser.newPage({ viewport, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch });
  page.setDefaultTimeout(12500);
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => {
    if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url());
  });
  if (!touch) await page.addInitScript(standardPad);
  const cdp = await page.context().newCDPSession(page);
  const wait = ms => page.waitForTimeout(Math.max(0, ms));
  const screen = name => page.locator('[data-screen=' + name + ']').waitFor();
  const shot = name =>
    page.screenshot({ path: out + '/' + (touch ? 'touch-' : 'pad-') + name + '.jpg', quality: 91, scale: 'css' });
  const pad = (buttons = [], axes = [0, 0, 0, 0], connected = true) =>
    page.evaluate(args => window.controller(...args), [buttons, axes, connected]);
  const press = async n => {
    await pad([n]);
    await wait(69);
    await pad();
    await wait(78);
  };
  const choose = async name => {
    await page.locator('#loader').waitFor({ state: 'hidden' });
    if (touch)
      return page
        .locator('[data-action=' + name + ']:visible')
        .first()
        .tap();
    for (let i = 0; i < 11; i++) {
      if ((await page.locator('#screen .selected').getAttribute('data-action')) === name) return press(0);
      await press(13);
    }
    throw Error('Unreachable by controller ' + name);
  };
  const ready = async () => {
    await page.waitForFunction(() => {
      const hud = document.querySelector('#hud');
      return !hud.hidden && hud.dataset.kind === 'bout' && document.querySelector('#loader').hidden;
    });
    const start = Date.now();
    return t => wait(t + start - Date.now());
  };
  const point = async (key, id = 2) => {
    const box = await page.locator('[data-pad=' + key + ']').boundingBox();
    return {
      id,
      x: Math.round(box.x + (id === 1 ? 0.88 : 0.5) * box.width),
      y: Math.round(box.y + box.height / 2),
      radiusX: 5,
      radiusY: 5
    };
  };
  const fingers = (...touchPoints) =>
    cdp.send('Input.dispatchTouchEvent', { type: touchPoints.length ? 'touchStart' : 'touchEnd', touchPoints });
  try {
    await page.goto(site.url, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-action=continue]').waitFor({ timeout: 30000 });
    await choose('settings');
    await choose('set-simple');
    if (touch) await choose('back');
    else await press(1);
    await choose('training');
    await screen('training');
    await choose('lesson-rush');
    const till = await ready();
    const right = await pointIfTouch('stick', 1),
      dodge = await pointIfTouch('evade'),
      grip = await pointIfTouch('clinch');
    await till(touch ? 1530 : 1510);
    if (touch) await fingers(right, dodge);
    else await pad([0], [1, 0, 0, 0]);
    if (touch) {
      await till(1640);
      await fingers();
    }
    await till(touch ? 1977 : 1880);
    if (touch) await fingers(right, grip);
    else await pad([5], [1, 0, 0, 0]);
    await page
      .locator('#htip')
      .filter({ hasText: /Follow/ })
      .waitFor({ timeout: 4000 });
    await wait(380);
    await shot('pin');
    await screen('result');
    if (touch) await fingers();
    else await pad();
    assert.match(await page.locator('#screen').innerText(), /well read/i);
    pass((touch ? 'Two thumbs' : 'Standard gamepad') + ' completed the rush, catch, turn and pin.');
    const saved = () => page.evaluate(() => localStorage.getItem('the-challenges.v1'));
    const before = await saved();
    await wait(330);
    await shot('rush-result');
    await choose('inspect');
    await screen('review');
    const bar = page.locator('.timeline input');
    await page.waitForFunction(() => document.querySelector('.timeline input').valueAsNumber >= 169);
    await choose('toggle');
    const time = await bar.inputValue();
    await wait(130);
    assert.equal(await bar.inputValue(), time);
    if (touch) {
      await choose('speed');
      assert.equal(await page.locator('[data-action=speed]').textContent(), '0.25×');
      const box = await bar.boundingBox();
      await page.touchscreen.tap(box.x + 0.784 * box.width, box.y + box.height / 2);
      assert.ok(Number(await bar.inputValue()) > Number(time));
    } else {
      await press(5);
      assert.ok(Number(await bar.inputValue()) > Number(time));
      await press(2);
      assert.equal(await page.locator('[data-action=speed]').textContent(), '0.25×');
      await pad([], [0, 0, 0.81, -0.39]);
      await wait(350);
      await pad();
    }
    await wait(180);
    await shot('review');
    const position = await bar.inputValue();
    const subject = page.locator('#subject');
    if (touch) {
      await page.touchscreen.tap(456, 195);
      assert.match(await subject.textContent(), /hand/);
    } else {
      await press(11);
      assert.match(await subject.textContent(), /head/);
      await press(11);
      assert.match(await subject.textContent(), /left hand/);
    }
    await wait(160);
    assert.equal(await bar.inputValue(), position);
    await shot('subject');
    if (touch) {
      const pending = page.waitForEvent('download');
      await choose('capture');
      const file = await pending;
      assert.equal(file.suggestedFilename(), 'the-challenges-' + position + '.png');
      await file.saveAs(out + '/touch-subject.png');
      await choose('center');
    } else await press(3);
    assert.equal(await subject.textContent(), '');
    if (touch) await choose('back');
    else await press(1);
    await screen('result');
    assert.equal(await saved(), before);
    pass((touch ? 'Touch scrub and quarter speed' : 'Gamepad orbit and zoom') + ' returned to the same score.');
    if (touch) {
      await choose('leave');
      await choose('lesson-escape');
      await ready();
      const guard = await point('guard');
      await page.locator('#htip').filter({ hasText: 'Bridge' }).waitFor();
      await wait(260);
      await fingers(right, guard);
      await wait(300);
      await fingers();
      await wait(102);
      await fingers(right, dodge);
      await wait(237);
      await fingers();
      await screen('result');
      assert.match(await page.locator('#screen').innerText(), /well read/i);
      await shot('escape');
      pass('Guard then bridge with two thumbs broke the pin.');
      await choose('home');
    } else {
      await press(8);
      await ready();
      await press(9);
      await screen('pause');
      await press(1);
      await ready();
      await pad([], [], false);
      await screen('pause');
      await shot('disconnect');
      await pad();
      await wait(220);
      await choose('home');
      pass('View reset the drill. Menu paused, B resumed and disconnect paused play.');
    }
    await screen('home');
    await choose('free');
    await screen('picker');
    if (!touch) {
      await press(15);
      await press(0);
      await page.locator('[data-action=rider-1][aria-pressed=true]').waitFor();
      await press(12);
      await press(15);
      await press(0);
      await page.locator('[data-action=seat-opponent][aria-pressed=true]').waitFor();
    }
    await choose('armed');
    await choose('spar');
    await ready();
    const move = async (name, index) => (touch ? page.locator('[data-pad=' + name + ']').tap() : press(index));
    await move('draw', 4);
    await page.locator('#steel .drawn').waitFor();
    if (touch) await choose('view');
    else await press(11);
    await wait(150);
    await move('toss', 7);
    await page.waitForFunction(() => document.querySelectorAll('#steel i').length === 2, null, { timeout: 1900 });
    await shot('throw');
    if (touch) await fingers(await point('tap'));
    else await pad([13]);
    await wait(731);
    if (touch) await fingers();
    else await pad();
    await screen('result');
    await wait(332);
    await shot('yield');
    assert.match(await page.locator('#screen').innerText(), /tap out/i);
    await choose('retry');
    await ready();
    assert.equal(await page.locator('#steel i').count(), 3);
    pass((touch ? 'Touch' : 'Gamepad') + ' changed view, threw one blade, yielded and rematched with three.');
  } catch (e) {
    await shot('failure');
    console.log(await page.locator('body').innerText());
    throw e;
  } finally {
    await page.close();
  }
  async function pointIfTouch(key, id) {
    return touch ? point(key, id) : undefined;
  }
}
try {
  await play(false);
  await play(true);
  assert.deepEqual(errors, []);
  writeFileSync(out + '/run.json', JSON.stringify({ url: site.url, emulated: true, checks, errors }, null, 2) + '\n');
} finally {
  await browser.close();
  site.server?.close();
}
