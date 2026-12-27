import assert from 'node:assert/strict';
import test from 'node:test';

import { Duel } from '../src/game/duel';
import { neutral } from '../src/game/fighters';
import { step } from '../src/game/frame';
import { Opponent } from '../src/game/opponent';

test('the audible boot precedes the last sidestep by a human reaction interval', () => {
  for (const opponent of [6, 11]) {
    for (const difficulty of [0, 1, 2] as const) {
      const d = new Duel({ opponent, difficulty });
      const brain = new Opponent(d);
      let boot = -1;
      for (let i = 0; i < 390; i++) {
        const input = neutral();
        if (boot > 0 && i === boot + 35) {
          input.x = 1;
          input.evade = true;
        }
        d.tick(input, brain.decide(d));
        if (boot < 0 && d.events.some(e => e.by === d.rival && e.kind === 'step' && e.value > 0.8)) boot = i;
        if (d.you.stats.slips) break;
      }
      assert.ok(boot > 0);
      assert.equal(d.you.stats.slips, 1);
      assert.equal(d.you.stats.damage, 0);
    }
  }
});

test('a sidestep still counts when the dodge recovers before a slow rush finishes', () => {
  for (const direction of [-1, 1]) {
    const d = new Duel({ opponent: 11, drill: true, difficulty: 0 });
    const partner = new Opponent(d, 'rush');
    for (let i = 0; i < 750 && !d.result; i++) {
      d.tick(
        {
          ...neutral(),
          x: (i >= 171 && i < 188) || i >= 243 ? direction : 0,
          evade: i === 171,
          clinch: i === 243,
          hold: i >= 243
        },
        partner.decide(d)
      );
      if (d.events.some(e => e.kind === 'miss' && e.by === d.rival)) {
        assert.equal(d.you.cooldown, 0);
        assert.ok(d.events.some(e => e.kind === 'slip' && e.by === d.you));
      }
    }
    assert.equal(d.you.stats.slips, 1);
    assert.equal(d.you.stats.counters, 1);
    assert.equal(d.you.stats.damage, 0);
    assert.deepEqual(d.result, { win: true, cause: 'submission' });
  }
});

test('guard drill separates an early block, a timed deflection and a late hit', () => {
  function meet(start: number, pulse = false) {
    const d = new Duel({ opponent: 1, drill: true, difficulty: 0 }),
      partner = new Opponent(d, 'guard');
    for (let i = 0; i < 400; i++) {
      d.tick({ ...neutral(), guard: i >= start && (!pulse || i % 24 !== 0) }, partner.decide(d));
      const contact = d.events.find(e => ['punch', 'miss', 'block', 'parry'].includes(e.kind));
      if (contact) return contact.kind;
    }
  }
  assert.equal(meet(0), 'block');
  assert.equal(meet(0, true), 'block');
  assert.equal(meet(225), 'parry');
  assert.equal(meet(257), 'parry');
  assert.equal(meet(360), 'punch');
});

test('one held sidestep and grip cannot play a bout or learn an escape', () => {
  for (const opponent of [6, 11, 12, 13, 14, 8]) {
    for (const difficulty of [0, 1, 2] as const) {
      const d = new Duel({ opponent, armed: opponent !== 6, lesson: opponent === 8, difficulty });
      const ai = new Opponent(d);
      for (let i = 0; i < 18 / step && !d.result; i++)
        d.tick({ ...neutral(), x: 1, hold: true, clinch: i === 0 }, ai.decide(d));
      assert.ok(!d.result?.win);
      assert.equal(d.you.stats.counters, 0);
    }
  }
});

test('the blade cannot come out of a sheath to finish a stripped throw', () => {
  const d = new Duel({ opponent: 13, armed: true, seed: 1 }),
    r = new Opponent(d);
  for (let i = 0; i < 324; i++) d.tick({ ...neutral(), draw: i === 0, toss: i === 183 }, r.decide(d));
  assert.equal(d.you.stats.throws, 0);
  assert.ok(d.you.blades.length + d.you.stats.lost === 3);
  assert.ok(d.loose.filter(a => a.by === d.you).every(a => !a.live));
});

test('point-blank tosses do not fly backwards and a committed release cannot track a dodge', () => {
  for (const close of [false, true]) {
    const d = new Duel({ armed: true });
    for (let i = 0; i < 290; i++) {
      d.tick(
        { ...neutral(), draw: i === 0, y: close && i < 123 ? 1 : 0, toss: i === 180 },
        { ...neutral(), x: i === 204 ? 1 : 0, evade: !close && i === 204 }
      );
    }
    assert.equal(d.you.stats.throws, close ? 0 : 1);
    assert.equal(d.rival.stats.damage, 0);
    assert.equal(d.you.blades.length, close ? 3 : 2);
  }
});

test('recovering clears the opening fatigue left by an earlier bout', () => {
  for (const strain of [0, 0.33]) {
    const d = new Duel({ strain });
    for (let i = 0; i < 400; i++) d.tick(neutral());
    assert.ok(Math.abs(d.you.fatigue - strain * 0.68) < 1e-5);
    for (let i = 0; i < 1250; i++) d.tick(neutral());
    assert.equal(d.you.fatigue, 0);
  }
});

test('a landing carries the previous lean into the pin without a one-tick head snap', () => {
  const d = new Duel({ opponent: 8, armed: true, lesson: true });
  const brain = new Opponent(d);
  let landings = 0;
  for (let i = 0; i < 16 / step; i++) {
    const before = d.grip?.phase;
    d.tick(neutral(), brain.decide(d));
    if (before === 'cast' && d.grip?.phase === 'pin') {
      landings++;
      for (const f of [d.you, d.rival]) {
        assert.ok(f.points.head.distanceTo(f.previous.head) < 0.018);
      }
    }
  }
  assert.ok(landings > 1);
});

test('two hooks at point-blank range keep the heads clear while loading the shoulders', () => {
  for (const [player, opponent] of [
    [8, 11],
    [0, 11],
    [0, 6],
    [8, 9],
    [0, 1]
  ]) {
    for (const delay of [0, 5, 10, 15, 90]) {
      const d = new Duel({ player, opponent });
      for (let i = 0; i < 201; i++) {
        const walk = { ...neutral(), y: i < 86 ? 1 : 0 };
        d.tick({ ...walk, power: i === 98 }, { ...walk, power: i === 98 + delay });
        assert.ok(d.you.points.head.distanceTo(d.rival.points.head) > 0.21);
      }
    }
  }
});

test('lowering a guard and losing a drawn blade blend out of the previous hand position', () => {
  for (const opponent of [6, 8, 12, 13]) {
    const d = new Duel({ opponent, armed: true, lesson: opponent === 8 });
    const brain = new Opponent(d);
    for (let i = 0; i < 8 / step && !d.result; i++) {
      d.tick({ ...neutral(), draw: i === 0, y: 1, strike: i >= 60 && i % 24 === 0 }, brain.decide(d));
      for (const f of [d.you, d.rival]) {
        for (const j of [0, 1]) {
          assert.ok(f.points.hands[j].fist.distanceTo(f.previous.hands[j].fist) < 0.152);
        }
      }
    }
  }
});

test('a hit or deflection stops the fist at contact as the elbow folds', () => {
  for (const opponent of [1, 6, 11, 12]) {
    for (const brace of [false, true]) {
      const d = new Duel({ opponent, armed: opponent === 12 });
      const brain = new Opponent(d);
      const r = d.rival;
      let followed = 0;
      for (let i = 0; i < 550 && followed < 18; i++) {
        const guard =
          brace &&
          ((r.move === 'cross' && r.age > 0.138) ||
            (r.move === 'rush' && r.age > 0.556) ||
            (r.move === 'jab' && r.age > 0.065) ||
            (r.move === 'hook' && r.age > 0.282));
        d.tick({ ...neutral(), guard }, brain.decide(d));
        if (!r.hitTime || !r.hit) continue;
        const fist = r.points.hands[r.side > 0 ? 1 : 0].fist;
        const toward = d.you.pos.clone().sub(r.pos).normalize();
        const through = fist.clone().sub(r.contactPoint).dot(toward);
        assert.ok(through < 0.032);
        assert.ok(fist.distanceTo(d.you.points.head) > 0.16);
        followed++;
      }
      assert.equal(followed, 18);
    }
  }
});
