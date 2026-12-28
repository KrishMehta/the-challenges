import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Bone, Quaternion, Skeleton } from 'three';

import { Duel } from '../src/game/duel';
import { imogen, neutral, xaden } from '../src/game/fighters';
import { q, v } from '../src/game/frame';
import { bladeLength, heldBlade, sockets } from '../src/game/weapons';
import { Rig } from '../src/rider/rig';
import { dagger, turnBlade } from '../src/rider/steel';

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
        const seat = f.form.pelvis.clone().multiply(sockets[slot].rotation);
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
