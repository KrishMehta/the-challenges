import assert from 'node:assert/strict';
import test from 'node:test';

import { Duel } from '../src/game/duel';
import { Exchange } from '../src/game/exchange';
import { neutral } from '../src/game/fighters';
import { step } from '../src/game/frame';

function poseData(d: Duel) {
  const { you, rival, grip, loose } = d;
  return JSON.stringify({
    time: d.time,
    riders: [you, rival].map(f => [
      f.pos,
      f.vel,
      f.time,
      f.form,
      f.points,
      f.blades,
      f.drawn,
      f.beltPull,
      f.heat,
      f.chalk,
      f.scuff
    ]),
    grip: grip && [grip.top === you, grip.phase, grip.age, grip.yaw, grip.origin],
    blades: loose.map(a => [a.by === you, a.slot, a.axis, a.p, a.velocity])
  });
}

test('seeking the grip, slip and tap preserves both solved poses without changing the bout', () => {
  const d = new Duel({ armed: true });
  const clip = new Exchange(d);
  const samples = new Map([[0, poseData(d)]]);
  for (let i = 0; i < 520; i++) {
    const p = neutral(),
      cpu = neutral();
    if (!i) cpu.power = true;
    if (i === 74) {
      p.evade = true;
      p.x = 1;
    }
    if (i === 122) p.clinch = true;
    if (i >= 122) {
      p.hold = true;
      p.x = 1;
    }
    if (d.result) d.settle();
    else d.tick(p, cpu);
    clip.record();
    if (i % 17 === 0 || d.events.length) samples.set(i + 1, poseData(d));
  }
  assert.deepEqual(d.result, { cause: 'submission', win: true });
  assert.equal(d.you.chalk, 0);
  assert.equal(d.rival.chalk, 1);
  assert.equal(d.you.scuff, 1);
  const end = poseData(d);
  const beats = clip.marks().map(m => m.label);
  for (const mark of ['Sidestep', 'Grip', 'Takedown', 'Tap']) assert.ok(beats.includes(mark), mark);
  for (const [tick, sample] of [...samples].reverse()) {
    clip.seek(tick);
    assert.equal(poseData(clip.view), sample);
    if (clip.view.grip) assert.equal(clip.view.grip.top, clip.view.you);
  }
  assert.equal(clip.view.result, null);
  assert.equal(poseData(d), end);
});

test('a long exchange keeps six seconds and can reverse through a thrown blade', () => {
  const d = new Duel({ armed: true }),
    clip = new Exchange(d);
  const samples = new Map<number, string>();
  for (let i = 0; i < 1850; i++) {
    d.tick({ ...neutral(), draw: i === 1199, toss: i === 1379 }, neutral());
    clip.record();
    if (i % 13 === 0 || d.loose[0]?.live || i === 1129 || i === 1849) samples.set(i + 1, poseData(d));
  }
  assert.equal(clip.last * step, 6);
  assert.ok(clip.marks().some(m => m.label === 'Throw'));
  let flight = false;
  for (const [tick, frame] of [...samples].reverse()) {
    if (tick < 1130) continue;
    clip.seek(tick - 1130);
    assert.equal(poseData(clip.view), frame);
    if (clip.view.loose[0]?.live) {
      assert.equal(clip.view.loose[0].by, clip.view.you);
      flight = true;
    }
  }
  assert.equal(flight, true);
  assert.equal(clip.view.you.blades.length, 3);
  assert.equal(d.you.blades.length, 2);
});
