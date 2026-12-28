import assert from 'node:assert/strict';
import test from 'node:test';

import { Duel } from '../src/game/duel';
import { neutral, pose } from '../src/game/fighters';
import { q, v } from '../src/game/frame';
import { gaze } from '../src/rider/gaze';

test('a rider follows the visible target in head space and releases a target behind them', () => {
  const d = new Duel();
  for (const rotation of [q(0), q(0.2, 0.93, 0.12), q(-1.4, 0.56, 1.05)]) {
    const f = d.you,
      g = d.rival;
    pose(f, { ...f.form, head: rotation });
    g.mode = f.mode = 'rest';
    function aim(x: number, y: number, z: number) {
      const target = v(x, y, z).applyQuaternion(rotation).add(f.points.head);
      g.points.head.copy(target);
      g.points.sternum.copy(target);
      return gaze(f, g);
    }
    assert.ok(aim(0.64, 0, -1).glance < -0.95);
    assert.ok(aim(-0.64, 0, -1).glance > 0.95);
    assert.ok(aim(0, 0.64, -1).look > 0.86);
    assert.ok(aim(0, -0.64, -1).look < -0.82);
    assert.deepEqual(aim(0.62, 0, 0.4), gaze(f));
    f.mode = 'view';
    assert.deepEqual(aim(0.62, 0, -1), gaze(f));
  }
});

test('the same rider on opposite sides can flush independently and cool down without floor marks', () => {
  const d = new Duel({ opponent: 0, tired: true });
  const fresh = d.you,
    tired = d.rival;
  const warm = tired.heat;
  assert.ok(warm > 0.4);
  for (let i = 0; i < 240; i++) d.tick(neutral());
  assert.ok(fresh.heat < 0.02);
  // The rival in this story branch has a permanent fatigue floor for the bout.
  assert.ok(tired.heat > warm);
  d.tick({ ...neutral(), power: true });
  for (let i = 0; i < 240; i++) d.tick(neutral());
  const peak = fresh.heat;
  assert.ok(peak > 0.1);
  for (let i = 0; i < 900; i++) d.tick(neutral());
  assert.ok(fresh.heat < peak * 0.7 && tired.heat > warm);
  for (const f of [fresh, tired]) assert.equal(f.chalk + f.scuff, 0);
});
