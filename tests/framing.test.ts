import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera } from 'three';

import { Duel } from '../src/game/duel';
import { neutral } from '../src/game/fighters';
import { v } from '../src/game/frame';
import { heldBlade } from '../src/game/weapons';
import { clearance } from '../src/world/framing';
import { impacts } from '../src/world/impact';

test('the orbit fits both poses from a rush to a pin and keeps drawn blades in view', () => {
  for (const armed of [false, true]) {
    const d = new Duel({ opponent: 11, armed });
    const camera = new PerspectiveCamera(38.3, 1);
    let seen = false;
    for (let t = 0; t < 350; t++) {
      const me = neutral(),
        cpu = neutral();
      if (armed) me.draw = t === 0;
      else {
        cpu.power = t === 0;
        me.evade = t === 74;
        if (me.evade || t >= 122) me.x = 1;
        me.clinch = t === 122;
        me.hold = t >= 122;
      }
      d.tick(me, cpu);
      if (t % 4) continue;
      const floor = d.grip?.phase === 'pin';
      seen ||= armed ? d.you.drawn >= 0 : floor;
      const angle = t * 0.05;
      const centre = d.you.pos.clone().lerp(d.rival.pos, 0.5);
      centre.y = floor ? 0.25 : 0.83;
      camera.aspect = [1.05, 1.33, 1.6, 2.16][(t / 4) % 4];
      camera.position.copy(centre).add(v(1.45 * Math.sin(angle), floor ? 1.32 : 0.55, 1.45 * Math.cos(angle)));
      camera.lookAt(centre);
      camera.translateZ(clearance(camera, d));
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      for (const who of [d.you, d.rival]) {
        const points = [who.points.head, ...who.points.hands.map(h => h.fist), ...who.form.feet.map(f => f.point)];
        if (who.drawn >= 0) points.push(heldBlade(who).tip);
        for (const pos of points) {
          const q = pos.clone().project(camera);
          assert.ok(Math.abs(q.x) < 0.94 && Math.abs(q.y) < 0.95 && Math.abs(q.z) < 1, `outside frame at tick ${t}`);
        }
      }
      assert.ok(clearance(camera, d) < 1e-5);
    }
    assert.ok(seen);
  }
});

test('the mat stays clean on a miss or a reset and dust stops with reduced motion', () => {
  const d = new Duel({ opponent: 11 });
  const fx = impacts();
  fx.cue(d, { kind: 'miss', by: d.rival, value: 1 });
  fx.update(0.01, 900, true);
  assert.equal(fx.points.visible, false);
  fx.cue(d, { kind: 'fall', by: d.you, value: 1 });
  fx.update(0.02, 900, true);
  assert.equal(fx.points.visible, true);
  fx.update(0.04, 900, false);
  assert.equal(fx.points.visible, false);
  fx.clear();
  fx.update(0.01, 900, true);
  assert.equal(fx.points.visible, false);
});

test('the same fall particles survive a rewind, a pause and a second review until reset', () => {
  const d = new Duel({ opponent: 11 });
  const fx = impacts();
  fx.cue(d, { kind: 'fall', by: d.you, value: 1 }, 12.25);
  const { geometry, material } = fx.points;
  assert.equal(geometry.drawRange.count, 60);
  const positions = geometry.getAttribute('position').array.slice();
  const launches = geometry.getAttribute('velocity').array.slice();
  for (const t of [13.5, 12.41, 12.41, 12, 12.41, 17.8]) {
    fx.update(0.029, 900, true, t);
    assert.equal(fx.points.visible, t === 12.41);
    assert.equal(material.uniforms.time.value, t);
    assert.equal(geometry.getAttribute('event').getX(0), 12.25);
    assert.deepEqual(geometry.getAttribute('position').array, positions);
    assert.deepEqual(geometry.getAttribute('velocity').array, launches);
  }
  fx.clear();
  fx.update(0, 900, true, 12.41);
  assert.equal(geometry.drawRange.count, 0);
  assert.equal(fx.points.visible, false);
});
