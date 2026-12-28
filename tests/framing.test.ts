import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera } from 'three';

import { Duel } from '../src/game/duel';
import { neutral } from '../src/game/fighters';
import { v } from '../src/game/frame';
import { heldBlade } from '../src/game/weapons';
import { arrivalCamera, clearance, nextSubject, pickSubject, target } from '../src/world/framing';
import { impacts } from '../src/world/impact';

test('walking out to either edge and orbiting keeps the rider in frame before both calls', () => {
  for (const aspect of [1.19, 1.6, 844 / 390]) {
    const camera = new PerspectiveCamera(49, aspect, 0.054, 148);
    for (const x of [-2.41, -1.3, -0.34, 0.53, 1.64, 2.41])
      for (const z of [1.124, 2.76, 3.59, 4.76, 5.23]) {
        const player = v(x, 0, z);
        for (const handoff of [undefined, 0, 0.53, 1]) {
          for (const turn of [-2.15, 0, 2.15])
            for (const lift of [-0.45, 0, 1.02]) {
              arrivalCamera(camera, player, handoff, turn, lift);
              camera.updateProjectionMatrix();
              camera.updateMatrixWorld();
              const head = player
                .clone()
                .add(v(0, 1.4, 0))
                .project(camera);
              assert.ok(
                Math.abs(head.x) < 0.91 && Math.abs(head.y) < 0.91 && head.z < 1,
                JSON.stringify({ aspect, x, z, handoff, turn, lift, head })
              );
            }
        }
      }
  }
});

test('picking the moving hand uses the projected pose and rotates through both riders', () => {
  const d = new Duel({ armed: true });
  const camera = new PerspectiveCamera(38.3, 1.6, 0.05, 150);
  camera.position.set(2.75, 1.6, 1.41);
  camera.lookAt(0, 0.86, 0);
  camera.setViewOffset(1440, 900, 0, 31.5, 1440, 900);
  camera.updateMatrixWorld();
  const hand = { rider: 'you', part: 'right hand' } as const;
  const begin = target(d, hand).clone();
  for (let tick = 0; tick < 80; tick++) {
    d.tick({ ...neutral(), draw: tick === 0 }, neutral());
    const p = target(d, hand).clone().project(camera);
    assert.deepEqual(pickSubject(camera, d, (p.x + 1) * 0.5, (1 - p.y) * 0.5, 900), hand);
  }
  assert.ok(target(d, hand).distanceTo(begin) > 0.08);
  assert.equal(pickSubject(camera, d, 0, 0, 900), undefined);
  const parts = new Set<string>();
  let part = nextSubject();
  while (part && parts.size < 16) {
    assert(!parts.has(JSON.stringify(part)));
    parts.add(JSON.stringify(part));
    part = nextSubject(part);
  }
  assert.equal(parts.size, 14);
});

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
