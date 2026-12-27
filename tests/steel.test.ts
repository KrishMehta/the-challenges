import assert from 'node:assert/strict';
import test from 'node:test';

import { Duel } from '../src/game/duel';
import { neutral, xaden } from '../src/game/fighters';
import { ground, step } from '../src/game/frame';
import { Opponent } from '../src/game/opponent';
import { beltHilt, bladeLength } from '../src/game/weapons';

test('the substitute reaches each hilt, draws it from its sheath and lets it go without a jump', () => {
  for (const difficulty of [0, 1, 2] as const) {
    const d = new Duel({ armed: true, opponent: xaden, lesson: true, difficulty });
    const brain = new Opponent(d);
    const seen = [0, 0, 0];
    for (let i = 0; i < 30 / step && d.you.blades.length; i++) {
      const prev = beltHilt(d.you, d.you.blades[0]);
      d.tick(neutral(), brain.decide(d));
      const palm = d.rival.points.hands[0].fist;
      const slot = d.you.blades[0];
      if (d.you.beltPull > 0) {
        seen[slot]++;
        assert.ok(palm.distanceTo(beltHilt(d.you, slot)) < 0.014);
        assert.ok(d.you.points.head.distanceTo(d.rival.points.head) > 0.238);
      }
      if (d.events.some(e => e.kind === 'disarm')) {
        const released = d.loose.at(-1)!;
        assert.ok(released.p.distanceTo(palm) < 0.014);
        assert.ok(released.p.distanceTo(prev) < 0.032);
        assert.equal(d.you.beltPull, 0);
        assert.equal(released.live, false);
      }
    }
    assert.ok(seen.every(n => n >= 18));
    assert.deepEqual(
      d.loose.map(a => a.slot),
      [0, 1, 2]
    );
  }
});

test('a missed throw crosses the seam in the air and settles without a second impact', () => {
  const d = new Duel({ armed: true });
  let clatter = 0;
  let outside = false;
  for (let i = 0; i < 480; i++) {
    const old = d.loose[0]?.p.clone();
    d.tick({ ...neutral(), draw: i === 0, toss: i === 180 }, { ...neutral(), x: i === 204 ? 1 : 0, evade: i === 204 });
    const knife = d.loose[0];
    if (!knife) continue;
    if (old) assert.ok(knife.p.distanceTo(old) < 0.131);
    if (Math.abs(knife.p.z) > 4.1 && knife.p.y > 0.13) outside = true;
    assert.ok(knife.p.y + Math.min(0, knife.axis.y * bladeLength) >= ground(knife.p) + 0.02);
    if (d.events.some(e => e.kind === 'clatter')) clatter++;
  }
  assert.equal(outside, true);
  assert.equal(clatter, 1);
  assert.equal(d.rival.stats.damage, 0);
  assert.equal(d.loose[0].landed, true);
  assert.equal(Math.abs(d.loose[0].axis.y), 0);
});
