import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';

import { chromium } from 'playwright';
import { captureMix } from './capture.mjs';
import { serve } from './serve.mjs';

const risk = process.argv.includes('--risk');
const drills = process.argv.includes('--drills');
assert.ok(!risk || !drills, 'Choose one campaign');
const sound = process.argv.includes('--sound');
const capture = sound || process.argv.includes('--video');
const external = process.argv.find(a => a.startsWith('https://'));
const site = external ? { url: external } : await serve();
const dir = 'showcase/' + (external ? 'live-' : '') + (risk ? 'risk' : drills ? 'drills' : 'clean');
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: !process.argv.includes('--visible') });
const viewport = { width: 1440, height: 900 };
const page = await browser.newPage({ viewport, recordVideo: capture ? { dir, size: viewport } : undefined });
const mix = sound ? await captureMix(page, dir) : undefined;
page.setDefaultTimeout(16000);
const errors = [];
page.on('pageerror', err => {
  errors.push(err.message);
  console.error(err);
});
page.on('response', r => {
  if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url());
});
page.on('console', m => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 220));
});
const k = page.keyboard;
const wait = t => page.waitForTimeout(Math.max(0, t));
const visible = selector => page.locator(selector).first().waitFor({ state: 'visible' });
const read = () => page.locator('body').innerText();
const press = async name => {
  await page.locator('#loader').waitFor({ state: 'hidden' });
  await page
    .locator('[data-action="' + name + '"]:visible')
    .first()
    .click();
};
const play = async kind => {
  // A locator's retry backoff can consume the whole first reaction window.
  await page.waitForFunction(kind => {
    const hud = document.querySelector('#hud');
    return !hud.hidden && hud.dataset.kind === kind && document.querySelector('#loader').hidden;
  }, kind);
  const started = Date.now();
  return t => wait(t + started - Date.now());
};
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('the-challenges.v1')).campaign);
const snap = async (name, t = 0) => {
  await wait(t);
  mix?.mark(name);
  await page.screenshot({ path: dir + '/' + name + '.jpg', quality: 91 });
};
const result = async name => {
  await visible('[data-screen=result] h2');
  await snap(name, 350);
  const text = (await read()).replaceAll('\n', ' ');
  console.log(name, text);
  return text;
};
const release = async (...buttons) => {
  for (const button of buttons) await k.up(button);
};
async function review() {
  const before = await saved();
  const heading = await page.locator('[data-screen=result] h2').textContent();
  await press('inspect');
  await visible('[data-screen=review] .timeline');
  await press('speed');
  const slider = page.locator('.timeline input');
  const box = await slider.boundingBox();
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
  await snap('review-grip', 240);
  await page.mouse.move(655, 475);
  await page.mouse.down();
  await page.mouse.move(903, 474, { steps: 32 });
  await page.mouse.up();
  await page.mouse.wheel(0, -204);
  await snap('review-orbit', 274);
  await k.press('Space');
  await wait(2420);
  await press('center');
  await snap('review-turn', 510);
  await k.press('Escape');
  await visible('[data-screen=result] h2');
  assert.equal(await page.locator('[data-screen=result] h2').textContent(), heading);
  assert.deepEqual(await saved(), before);
  console.log('Reviewed the turn at quarter speed. Campaign and result unchanged.');
}

async function ridePin() {
  // Follow the visible shoulder hint with a human delay. A different throw
  // or a tired opponent can move the turn by several hundred milliseconds.
  const deadline = Date.now() + 6350;
  let side = 'd',
    landed = false;
  while (Date.now() < deadline) {
    const hint = await page.locator('#htip').textContent();
    const lift = hint.match(/Follow the lift\s*([AD])/i);
    if (lift) {
      landed = true;
      const next = lift[1].toLowerCase();
      if (next !== side) {
        await wait(175);
        await k.up(side);
        await k.down(next);
        side = next;
      }
    } else if (landed || /turn out|Find your feet|Brace/i.test(hint)) break;
    if (await page.locator('[data-screen=result]').count()) break;
    await wait(65);
  }
  await release('e', 'd', 'a');
}
async function dodge(tick, at = 1580) {
  await tick(at);
  await k.down('d');
  await k.press('Space');
  await tick(at + 372);
  await k.down('e');
  await ridePin();
}
async function parry(tick, at, delay = 195) {
  await tick(at);
  await k.down('Shift');
  await tick(at + delay);
  await k.down('e');
  await k.down('d');
  await tick(at + 1010);
  await k.up('Shift');
  await ridePin();
}
async function readList(i) {
  await press('sneak');
  await play('sneak');
  await k.down('Shift');
  await k.down('w');
  if (i === 1) {
    await snap('sneak', 1350);
    await snap('lantern', 1330);
  }
  await page.locator('#htask').getByText('The ledger is open').waitFor();
  await release('w', 'Shift');
  if (i === 1) await snap('ledger', 240);
  await k.press('e');
  await visible('[data-action=scout]');
  await snap('plan-' + i, 340);
  assert.equal((await saved()).night.list, 'found');
}
async function reload() {
  const c = await saved();
  await mix?.flush();
  await page.reload();
  await visible('[data-action=continue]');
  await press('continue');
  // A pending drill is live on the first frame after loading. A slow poll
  // here can spend the entire sidestep window before the driver takes over.
  await page.waitForFunction(() => document.querySelector('#loader').hidden);
  const after = await saved();
  assert.deepEqual(after, c);
  console.log('Restored checkpoint', c.at, 'week', c.week, c.night.spent);
}
async function drill(name) {
  await press('partner');
  const tick = await play('bout');
  if (name === 'rhiannon') await dodge(tick, 1570);
  else {
    await tick(2480);
    await k.down('Shift');
    await k.down('d');
    await tick(4880);
    await release('Shift', 'd');
  }
  await result(name);
  await press('leave');
}
async function train(week) {
  await press('drill');
  if (week === 1) {
    await play('bout');
    await reload();
    assert.equal((await saved()).night.pending, 'drill');
  }
  const tick = await play('bout');
  if (week === 1) await dodge(tick, 1540);
  else {
    await tick([0, 0, 2740, 2470, 2020][week]);
    await k.down('Shift');
    if (week === 3) await k.down('d');
    await wait(week === 3 ? 1850 : 565);
    await release('d', 'Shift');
  }
  const text = await result('drilled-' + week);
  assert.match(text, /well read/i);
  await press('leave');
  await visible('[data-action=dawn]');
  assert.ok((await saved()).night.trained);
}

async function run() {
  await page.goto(site.url, { waitUntil: 'domcontentloaded' });
  await visible('[data-action=continue]');
  console.log('Ready', await page.evaluate(() => performance.getEntriesByName('hall-ready')[0].startTime));
  await snap('home', 690);
  await press('settings');
  await press('set-simple');
  await press('back');
  await press('continue');
  let tick = await play('walk');
  await snap('arrival', 1100);
  await snap('watch-bout', 1100);
  await tick(4240);
  await snap('call');
  await k.down('w');
  await tick(5520);
  await snap('entry');
  tick = await play('bout');
  await k.up('w');
  await snap('imogen', 360);
  if (drills) {
    await parry(tick, 1730, 280);
  } else if (risk) {
    await dodge(tick);
  } else {
    await tick(720);
    await k.down('Shift');
    await tick(2200);
    await k.up('Shift');
    await k.down('t');
    await tick(3050);
    await k.up('t');
  }
  const a = await result('assessment');
  if (drills) assert.match(a, /Violet wins/i);
  else if (!risk) assert.ok(a.includes('yielded'));
  await press('next');
  await visible('[data-action=rhiannon]');
  await snap('ward', 560);
  await press('rhiannon');
  if (risk || drills) {
    await press('pass');
    await press('pass');
  } else {
    await drill('rhiannon');
    await drill('sawyer');
  }
  for (let i = 1; i <= 4; i++) {
    await visible('[data-action=sneak]');
    await snap('book-' + i, 520);
    if (!risk && !drills && i === 3) {
      await press('sneak');
      await play('sneak');
      await k.down('w');
      await visible('[data-action=recover]');
      await k.up('w');
      assert.equal((await saved()).night.list, 'missed');
      await snap('missed', 370);
    } else if (!risk && !drills && i === 4) {
      await press('skipped');
    } else {
      await readList(i);
      if (!risk || i === 1) {
        await press('scout');
        await play('watch');
        await snap('scout-' + i, 1550);
        await visible('[data-action=remember]');
        await snap('notes-' + i, 370);
        const tell = ['The shoulder drops', 'The blade pulls back', 'Both hands reach', 'A second straight'][i - 1];
        await page.getByRole('button', { name: tell }).click();
        await visible('[data-action=dawn]');
        assert.ok((await saved()).night.studied);
      }
    }
    if (risk) {
      await press('risk');
      await snap('risk-' + i, 385);
      await press('accept');
    }
    if (drills) await train(i);
    else if (!risk || i > 1) await press('recover');
    await visible('[data-action=dawn]');
    if (i === 1) await reload();
    await snap('choices-' + i, 470);
    await press('dawn');
    if (i < 4) {
      await visible('[data-action=enter]');
      const { night } = await saved();
      console.log('Week', i, night);
      await snap('challenge-' + i, 720);
      await press('enter');
      tick = await play('bout');
      await snap('start-' + i, 350);
      if (i === 1) await dodge(tick, night.effect === 'tired' ? 1660 : 1584);
      if (i === 2) await parry(tick, night.effect === 'tired' ? 2880 : 2830);
      if (i === 3) {
        await tick(1320);
        await k.down('Shift');
        await tick(2120);
        await release('Shift');
        await parry(tick, night.effect === 'tired' ? 2800 : 2560, 325);
      }
      const summary = await result('verdict-' + i);
      if (i === 1 && !summary.includes('Violet wins')) {
        await press('retry');
        tick = await play('bout');
        await dodge(tick, 1650);
        await result('retry-' + i);
      }
      if (i === 1 && process.argv.includes('--review')) await review();
      await press('next');
    }
  }
  tick = await play('walk');
  await snap('absence', 1110);
  await tick(4220);
  await snap('volunteer');
  await k.down('w');
  await tick(5830);
  await snap('quiet');
  tick = await play('bout');
  await release('w');
  await snap('lesson', 560);
  if (drills) {
    await k.down('t');
    await wait(682);
    await k.up('t');
    await result('yield-substitute');
    assert.equal(await page.locator('[data-action=next]:visible').count(), 0);
    await press('retry');
    tick = await play('bout');
    await parry(tick, 1750, 260);
  } else {
    if (!risk) {
      await tick(2470);
      await snap('stripped');
      await tick(3710);
      await snap('held');
      await tick(6500);
      await snap('released');
      await k.press('q');
      await tick(8170);
      await snap('second');
    }
    await page
      .locator('#htip')
      .filter({ hasText: /turn out|Bridge/i })
      .waitFor({ timeout: 16000 });
    await k.down('Shift');
    await k.down('d');
    await wait(420);
    await k.press('Space');
    await visible('[data-screen=result] h2');
    await release('d', 'Shift');
  }
  const lesson = await result('learned');
  if (drills) assert.match(lesson, /balance broken/i);
  await press('next');
  await visible('[data-action=gate]');
  await snap('debrief', 440);
  await press('gate');
  tick = await play('outside');
  await snap('steps', 750);
  await k.down('w');
  await snap('ridge', 1700);
  await snap('course', 2170);
  await release('w');
  await visible('[data-screen=done] h2');
  await snap('results', 600);
  const c = await saved();
  assert.equal(c.at, 'done');
  assert.equal(c.history.length, 5);
  assert.equal(c.attention, risk ? 4 : 0);
  assert.ok(c.history[4].win);
  assert.equal(c.history[4].opponent, 8);
  assert.equal(page.url(), site.url);
  assert.deepEqual(errors, []);
  writeFileSync(dir + '/run.json', JSON.stringify(c, null, 2) + '\n');
  console.log(
    'Campaign complete',
    c.history.map(a => [a.opponent, a.win, a.cause, Math.round(a.seconds)])
  );
  await press('new');
  await press('back');
  await press('continue');
  await visible('[data-screen=done] h2');
  await press('training');
  await visible('[data-action=lesson-guard]');
  assert.deepEqual(await saved(), c);
}
try {
  await run();
} catch (e) {
  console.log(await read(), errors);
  await snap('failure');
  throw e;
} finally {
  await mix?.flush().catch(e => console.error(e.message));
  const end = Date.now();
  await page.close();
  await browser.close();
  site.server?.close();
  await mix?.render(end);
}
