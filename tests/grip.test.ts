import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Bone, Quaternion, Skeleton, type Vector3 } from 'three';

import { Duel } from '../src/game/duel';
import { absent, imogen, neutral, xaden } from '../src/game/fighters';
import { q, step, v } from '../src/game/frame';
import { lock, onMat, phase } from '../src/game/grapple';
import { Opponent, pinSide } from '../src/game/opponent';
import { place, walkOn } from '../src/game/venue';
import { beltHilt, bladeLength, heldBlade, sockets } from '../src/game/weapons';
import { Rig } from '../src/rider/rig';
import { dagger, seatSheath, sheath, turnBlade } from '../src/rider/steel';
import { substitution } from '../src/world/call';

function uniform(broad: boolean) {
  const glb = readFileSync('public/rider/uniform-' + (broad ? 'm' : 'f') + '.glb');
  const model = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
  const joints: number[] = model.skins[0].joints;
  const bones = joints.map(index => {
    const node = model.nodes[index];
    const bone = new Bone();
    bone.name = node.name;
    bone.position.fromArray(node.translation);
    return bone;
  });
  for (const [i, index] of joints.entries()) {
    for (const child of model.nodes[index].children ?? []) bones[i].add(bones[joints.indexOf(child)]);
  }
  return new Skeleton(bones);
}

test('Hold the line on both boots and move as soon as the mat opens', () => {
  const f = place(0, -0.34, 4.76, 0, 'walk');
  for (let i = 0; i < 385; i++) walkOn(f, 0, -2.04, 0, 2.76);
  assert.ok(Math.abs(f.pos.z - 2.76) < 0.001);
  assert.ok(f.vel.length() < 0.001);
  for (const foot of f.gait) assert.equal(foot.progress, 1);
  walkOn(f, 0, -2.04, 0, 1.124);
  assert.ok(f.pos.z < 2.76);
  for (let i = 0; i < 195; i++) walkOn(f, 0, -2.04, 0, 1.124);
  assert.ok(Math.abs(f.pos.z - 1.124) < 0.001);
});

test('Carry the substitution through both departures with continuous hands and one volunteer', () => {
  for (const sick of [false, true]) {
    const violet = place(0, -0.34, 4.76, 0, 'walk', 3);
    const cadet = place(absent, 0.75, -1.37, 2.31, 'rest', 2);
    const rival = place(xaden, -2.38, -2.56, -2.77);
    const dain = place(5, 1.26, 2.221, 1.84);
    const actors = [rival, cadet, dain].map(f => {
      const bones = uniform(f.broad),
        rig = new Rig(bones, []);
      const watched = ['ForeL', 'ForeR', 'PalmL', 'PalmR'].map(name => bones.getBoneByName(name)!);
      const prev: Quaternion[] = [];
      return () => {
        rig.update(f);
        for (const [i, bone] of watched.entries()) {
          const rotation = bone.getWorldQuaternion(new Quaternion());
          if (prev[i]) assert.ok(prev[i].angleTo(rotation) < 0.42, f.id + ' ' + bone.name + ' snapped');
          prev[i] = rotation;
        }
      };
    });
    let calls = 0,
      open = false;
    for (let i = 0; i < 848; i++) {
      const t = i * step - 3.72;
      walkOn(violet, 0, -2.04, 0, t < 0 ? 2.76 : 1.124);
      substitution(violet, rival, dain, cadet, sick, t);
      if (i === 96) {
        assert.equal(cadet.form.feet[0].point.y > cadet.form.feet[1].point.y + 0.068, !sick);
        assert.equal(cadet.form.breath > 0.43, sick);
      }
      const mouth = (rival.form.speech ?? 0) > 0.56;
      if (mouth && !open) calls++;
      open = mouth;
      for (const update of actors) update();
    }
    assert.equal(calls, 4);
    assert.ok(cadet.pos.x > 3.82);
    assert.ok(rival.pos.distanceTo(v(0, 0, -1.124)) < 0.01);
    assert.equal(rival.blades.length, 0);
    assert.equal(violet.blades.length, 3);
  }
});

test('Keep the skinned hand on each hilt through the draw, thrust and release', () => {
  const blade = dagger();
  blade.geometry.computeBoundingBox();
  const tip = v(0, blade.geometry.boundingBox!.max.y, 0);
  assert.ok(Math.abs(tip.y - bladeLength) < 1e-7);
  for (const player of [0, imogen, xaden]) {
    for (const slot of [0, 1, 2]) {
      const duel = new Duel({ player, opponent: 11, armed: true });
      const f = duel.you;
      f.blades.splice(0, slot);
      const skeleton = uniform(f.broad);
      const rig = new Rig(skeleton, []);
      const hand = skeleton.getBoneByName('PalmR')!;
      const sleeve = skeleton.getBoneByName('ForeR')!;
      const previous = new Quaternion(), previousSleeve = new Quaternion();
      let lastBlade: Quaternion | undefined;
      for (let tick = 0; tick < 270; tick++) {
        duel.tick({ ...neutral(), draw: tick === 0, strike: tick === 70, toss: tick === 180 }, neutral());
        rig.update(f);
        const rotation = hand.getWorldQuaternion(new Quaternion());
        const roll = sleeve.getWorldQuaternion(new Quaternion());
        if (tick) {
          assert.ok(rotation.angleTo(previous) < 0.45, 'wrist snapped');
          assert.ok(roll.angleTo(previousSleeve) < 0.52, 'forearm flipped');
        }
        previous.copy(rotation);
        previousSleeve.copy(roll);
        assert.ok(rig.position('PalmR').distanceTo(hand.getWorldPosition(v())) < 1e-6);
        if (tick === 90) assert.equal(f.drawn, slot);
        if (f.drawn < 0) continue;

        // Centre of the grip, measured between the palm and bent fingers.
        const grip = v(-0.038, -0.07, 0).multiplyScalar(f.broad ? 1.06 : 0.96).applyQuaternion(q(0, 0, 0.424));
        hand.localToWorld(grip).multiplyScalar(f.scale).add(f.pos);
        const { base, axis, tip: contact } = heldBlade(f);
        const seat = new Quaternion();
        seatSheath(seat, slot, f);
        assert.ok(seat.angleTo(f.form.pelvis.clone().multiply(sockets[slot].rotation)) < 1e-6);
        turnBlade(blade.quaternion, axis, seat, f.move === 'draw' ? f.age : 1, f.yaw);
        if (lastBlade) assert.ok(blade.quaternion.angleTo(lastBlade) < 0.3, 'blade flipped');
        else assert.ok(blade.quaternion.angleTo(seat) < 1e-6);
        lastBlade = blade.quaternion.clone();
        const visible = tip.clone().applyQuaternion(blade.quaternion).add(base);
        assert.ok(visible.distanceTo(contact) < 1e-6, 'visible tip left its contact point');
        const offset = grip.sub(base);
        assert.ok(Math.abs(offset.dot(axis)) < 0.028, 'grip slid beyond the hilt');
        assert.ok(offset.cross(axis).length() < 0.002, 'grip missed the hilt');
      }
      assert.equal(f.stats.throws, 1);
    }
  }
});

test('Keep the guard and sheath above the mat through pins, knockouts and recovery', () => {
  const positions = sockets.map((_, i) => [dagger(), sheath(i)].map(mesh => mesh.geometry.attributes.position));
  const rotation = new Quaternion(), point = v(), up = v();
  for (const player of [0, xaden]) {
    for (const fall of ['down', 'cast'] as const) {
      const { you, rival } = new Duel({ player, opponent: 11, armed: true });
      const grip = lock(rival, you, 0, false);
      const sequence = fall === 'cast' ? (['cast', 'pin', 'rise'] as const) : (['down'] as const);
      for (const stage of sequence) {
        phase(grip, stage);
        for (let tick = 0; tick <= (stage === 'rise' ? 160 : 80); tick += 4) {
          grip.age = tick * step;
          if (stage === 'pin') {
            grip.lift = Math.sin(Math.PI * tick / 80);
            grip.roll = -0.9 * grip.lift;
          }
          onMat(grip);
          for (const [slot, parts] of positions.entries()) {
            const height = beltHilt(you, slot).y;
            seatSheath(rotation, slot, you);
            up.set(0, 1, 0).applyQuaternion(rotation.invert());
            for (const vertices of parts) {
              let clearance = Infinity;
              for (let index = 0; index < vertices.count; index++) {
                clearance = Math.min(clearance, height + point.fromBufferAttribute(vertices, index).dot(up));
              }
              assert.ok(clearance > 0, `${stage} at ${tick} left slot ${slot} inside the mat`);
            }
          }
        }
      }
    }
  }
});

test('Keep the skinned elbows continuous and the heels planted through a pin and escape', () => {
  const duel = new Duel({ opponent: xaden, lesson: true, armed: true });
  const ai = new Opponent(duel);
  const riders = [duel.you, duel.rival].map(f => {
    const skeleton = uniform(f.broad);
    const rig = new Rig(skeleton, []);
    const previous = new Map<string, Quaternion>();
    return {
      joint: (name: string) => rig.position(name).clone().multiplyScalar(f.scale).add(f.pos),
      update() {
        rig.update(f);
        for (const name of ['ForeL', 'ForeR', 'PalmL', 'PalmR']) {
          const turn = skeleton.getBoneByName(name)!.getWorldQuaternion(new Quaternion());
          const last = previous.get(name);
          if (last) assert.ok(turn.angleTo(last) < 0.45, name + ' flipped');
          previous.set(name, turn);
        }
        for (const name of ['CalfL', 'CalfR']) assert.ok(this.joint(name).y > 0.045, name + ' sank through the mat');
      }
    };
  });
  const boots = ['BootL', 'BootR'];
  let plant: Vector3[] | undefined;
  for (let tick = 0; tick < 960 && !duel.result; tick++) {
    const p = neutral(),
      h = duel.grip;
    if (h?.phase === 'pin' && h.age > 0.38) {
      p.guard = true;
      p.x = pinSide(h.age, h.weak);
      p.evade = h.age > 0.58;
    }
    duel.tick(p, ai.decide(duel));
    if (!duel.grip) continue;
    for (const rider of riders) rider.update();
    const [lower, upper] = riders;
    if (duel.grip.phase === 'cast') {
      const support = Math.min(...['BootL', 'BootR', 'ToeL', 'ToeR'].map(name => upper.joint(name).y));
      assert.ok(support < 0.12, 'both feet lifted during the throw');
    }
    if (duel.grip.phase !== 'pin') continue;
    plant ??= boots.map(lower.joint);
    for (const [i, name] of boots.entries())
      assert.ok(lower.joint(name).distanceTo(plant[i]) < 0.003, 'boot slid during bridge');
    assert.ok(duel.rival.points.hands[1].fist.distanceTo(lower.joint('PalmR')) < 0.085, 'lost the wrist');
  }
  assert.ok(plant);
  assert.deepEqual(duel.result, { win: true, cause: 'escape' });
});

test('Rest the head and forearms on the mat and finish the standing step after a knockout', () => {
  const { you, rival } = new Duel({ opponent: imogen });
  you.gait[1].foot.y += 0.066;
  you.gait[1].lift = 0.066;
  const h = lock(you, rival, 0, false);
  phase(h, 'down');
  h.age = 0.66;
  onMat(h);
  const rig = new Rig(uniform(rival.broad), []);
  rig.update(rival);
  const height = (name: string) => rig.position(name).y * rival.scale;
  assert.ok(height('Head') > 0.088 && height('Head') < 0.136);
  for (const name of ['ForeL', 'ForeR']) assert.ok(height(name) > 0.04 && height(name) < 0.1);
  for (const foot of you.form.feet) assert.ok(Math.abs(foot.point.y - 0.086 * you.scale) < 0.002);
});
