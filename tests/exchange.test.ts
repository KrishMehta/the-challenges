import assert from 'node:assert/strict';
import test from 'node:test';

import { Duel } from '../src/game/duel';
import { neutral } from '../src/game/fighters';
import { step, sweep, v } from '../src/game/frame';

function exchange(evade: number, side: number, grip: number, pressure: boolean) {
  const d = new Duel(),
    events: string[] = [];
  let closest = Infinity,
    slide = 0,
    tip = 0;
  for (let i = 0; i < 850 && !d.result; i++) {
    const a = neutral(),
      b = neutral();
    const left = d.you.gait.map(g => g.foot.clone());
    if (i === 0) b.power = true;
    if (i === evade) {
      a.evade = true;
      a.x = side;
    }
    if (i === grip) a.clinch = true;
    if (i >= grip && pressure) {
      a.hold = true;
      a.x = side;
    }
    if (!pressure && d.grip?.top === d.rival) {
      b.hold = true;
      b.x = d.rival.dodge;
    }
    d.tick(a, b);
    for (const e of d.events) if (e.kind !== 'step') events.push(e.kind);
    if (d.grip) {
      const landmarks = (f: typeof d.you) => [f.points.head, f.points.chest, f.points.sternum, f.points.hip];
      for (const p of landmarks(d.you))
        for (const q of landmarks(d.rival)) closest = Math.min(closest, p.distanceTo(q));
      if (d.grip.phase === 'pin')
        tip = Math.max(tip, d.grip.top.points.hands[1].fist.distanceTo(d.grip.under.points.hands[1].fist));
    } else {
      for (const [index, leg] of d.you.gait.entries()) {
        if (leg.progress === 1 && left[index].y < 0.086 * d.you.scale + 0.00001)
          slide = Math.max(slide, leg.foot.distanceTo(left[index]));
      }
    }
  }
  return { d, events, closest, slide, tip };
}

test('moving the same sidestep before commitment or after contact lets the rush land', () => {
  for (const dir of [-1, 1]) {
    for (const tick of [8, 22, 108]) {
      const { d, events } = exchange(tick, dir, 123, true);
      assert.ok(events.includes('punch'));
      assert.equal(d.you.stats.damage, 1);
      assert.equal(d.you.stats.counters, 0);
    }
  }
});

test('a planted sidestep into the arm gives a genuine counter, paired fall and wrist pin', () => {
  for (const dir of [-1, 1]) {
    const { d, events, closest, slide, tip } = exchange(74, dir, 122, true);
    assert.deepEqual(events, ['scrape', 'swing', 'miss', 'slip', 'breath', 'swing', 'clinch', 'fall', 'tap']);
    assert.equal(d.you.stats.damage, 0);
    assert.equal(d.you.stats.takedowns, 1);
    assert.equal(d.you.stats.counters, 1);
    assert.ok(d.time > 3 && d.time < 4.1);
    assert.deepEqual(d.result, { win: true, cause: 'submission' });
    assert.ok(closest > 0.235, 'torso and head separation ' + closest);
    assert.ok(slide < 0.003, 'stationary boot travel ' + slide);
    assert.ok(tip < 0.163, 'wrist control ' + tip);
  }
});

test('giving up the grip leaves time for the defender to reverse it', () => {
  const { d, events } = exchange(74, 1, 122, false);
  assert.ok(events.includes('reversal'));
  assert.equal(d.rival.stats.reversals, 1);
  assert.equal(d.result?.win, false);
});

test('the sweep sees a narrow crossing in one tick and rejects a visible gap', () => {
  assert.equal(sweep(v(-0.5), v(0.5), v(0, 0, 0.17), v(0, 0, 0.17), 0.169), -1);
  assert.equal(sweep(v(-0.5), v(0.5), v(0, 0, 0.17), v(0, 0, -0.17), 0.016), 0.5);
});

test('unarmed assessment has no equipment and yielding must be deliberate', () => {
  const d = new Duel({ opponent: 6 });
  const a = { ...neutral(), draw: true, toss: true, tap: true };
  for (let t = 0; t < 0.38; t += step) d.tick(a);
  assert.equal(d.you.drawn, -1);
  assert.equal(d.loose.length, 0);
  assert.equal(d.result, null);
  d.tick(neutral());
  assert.equal(d.tapTime, 0);
  for (let t = 0; t < 0.64; t += step) d.tick(a);
  assert.deepEqual(d.result, { win: false, cause: 'yield' });
});
