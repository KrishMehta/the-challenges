import assert from 'node:assert/strict';
import test from 'node:test';

import {
  available,
  matchRules,
  morning,
  nextNight,
  noteBout,
  outcome,
  pairing,
  readCampaign,
  spend,
  start
} from '../src/game/campaign';
import { Duel } from '../src/game/duel';
import { absent, neutral, xaden } from '../src/game/fighters';
import { Opponent, pinSide } from '../src/game/opponent';
import { journal, key, restore } from '../src/save';

function counter(d: Duel) {
  const brain = new Opponent(d);
  let guardUntil = 0;
  for (let i = 0; i < 120 * 30 && !d.result; i++) {
    const p = neutral(),
      me = d.you,
      r = d.rival,
      h = d.grip;
    if (h) {
      p.x = h.phase === 'pin' ? pinSide(h.age, h.weak) : me.dodge;
      p.guard = h.top !== me;
      p.hold = h.top === me;
      p.evade = h.phase === 'pin' && h.age > 0.45 && h.age < 0.46;
    } else {
      if (r.move === 'rush' && r.age > 0.93 * r.wind && r.age < r.wind + 0.05) {
        p.evade = true;
        p.x = 1;
      }
      if (
        (r.move === 'hook' && r.age > 0.33) ||
        (r.move === 'reach' && r.age > 0.183) ||
        (r.move === 'cross' && r.age > 0.163) ||
        (r.move === 'jab' && r.age > 0.143) ||
        (r.move === 'throw' && r.age > 0.201)
      )
        guardUntil = d.time + 0.187;
      p.guard = guardUntil > d.time;
      if (r.open > 0 || me.slip > 0 || me.parry > 0) {
        p.clinch = me.move === 'ready' && d.distance < 1.29;
        p.hold = true;
        if (d.distance > 1.16) p.y = 1;
      }
    }
    d.tick(p, brain.decide(d));
  }
  return d.result;
}

for (const risk of [false, true]) {
  test((risk ? 'risk' : 'clean') + ' campaign can win every bout, even the last change of opponent', () => {
    const c = start(104);
    for (let week = 0; week <= 4; week++) {
      assert.equal(c.week, week);
      if (week === 0) c.at = 'assessment';
      else {
        assert.equal(c.at, 'book');
        c.at = 'plan';
        c.night.list = 'found';
        assert.ok(spend(c, risk ? 'risk' : 'scout'));
        assert.ok(spend(c, 'recover'));
        assert.equal(spend(c, 'drill'), false);
        morning(c);
        assert.deepEqual(readCampaign(JSON.parse(JSON.stringify(c))), c);
      }
      const d = new Duel(matchRules(c, 1));
      assert.equal(d.rules.armed, week > 0);
      if (week === 4) {
        assert.equal(c.at, 'substitute');
        assert.equal(pairing(c), xaden);
        assert.equal(d.rules.drill, false);
      }
      const result = counter(d);
      assert.equal(result?.win, true, 'week ' + week);
      assert.ok(noteBout(c, d));
      assert.ok(!noteBout(c, d));
      if (week === 0) {
        assert.equal(c.at, 'ward');
        nextNight(c);
      }
    }
    assert.equal(c.history.length, 5);
    assert.equal(c.at, 'debrief');
    assert.equal(c.attention, risk ? 4 : 0);
  });
}

test('a missed list costs scouting but still starts the challenge', () => {
  const c = start(33);
  c.at = 'plan';
  c.week = 1;
  c.night.list = 'missed';
  assert.ok(!available(c, 'scout'));
  assert.ok(!available(c, 'risk'));
  assert.ok(spend(c, 'drill'));
  assert.ok(!spend(c, 'drill'));
  morning(c);
  assert.equal(pairing(c), 11);
  assert.equal(c.at, 'morning');
});

test('a gamble is repeatable across reloads, and an absence brings a reserve', () => {
  const effects = new Set<string>();
  for (let seed = 1; seed <= 100; seed++) {
    const c = start(seed);
    c.at = 'plan';
    c.week = 2;
    c.night.list = 'found';
    spend(c, 'risk');
    const effect = outcome(c);
    assert.equal(outcome(JSON.parse(JSON.stringify(c))), effect);
    effects.add(effect);
    morning(c);
    if (effect === 'absent') assert.equal(pairing(c), absent);
    assert.equal(c.history.length, 0);
    assert.equal(matchRules(c, 1).tired, effect === 'tired');
  }
  assert.deepEqual(effects, new Set(['unchanged', 'tired', 'absent']));
});

test('the substitute takes one dagger per hold and releases it without completing the lesson', () => {
  const d = new Duel({ opponent: xaden, lesson: true, armed: true }),
    brain = new Opponent(d);
  const lost: number[] = [];
  let releases = 0;
  for (let i = 0; i < 120 * 36; i++) {
    d.tick(neutral(), brain.decide(d));
    for (const e of d.events) {
      if (e.kind === 'release') releases++;
      if (e.kind === 'disarm') lost.push(e.value);
    }
  }
  assert.deepEqual(lost, [0, 1, 2]);
  assert.equal(d.you.blades.length, 0);
  assert.equal(d.result, null);
  assert.ok(releases >= 3);
  for (let i = 0; i < 120 * 10 && !d.result; i++) {
    const p = neutral(),
      h = d.grip;
    if (h) {
      p.x = h.phase === 'pin' ? pinSide(h.age, h.weak) : 1;
      p.guard = true;
    }
    d.tick(p, brain.decide(d));
  }
  assert.deepEqual(d.result, { win: true, cause: 'escape' });
});

test('drawing and releasing a thrown blade spends exactly one usable slot', () => {
  const d = new Duel({ armed: true });
  for (let n = 0; n < 4; n++) {
    for (let i = 0; i < 240; i++) d.tick({ ...neutral(), draw: i === 0, toss: i === 74 });
    assert.equal(d.you.blades.length, Math.max(0, 2 - n));
    assert.equal(d.you.drawn, -1);
  }
  assert.deepEqual(
    d.loose.map(a => a.slot),
    [0, 1, 2]
  );
  assert.equal(d.you.stats.throws, 3);
  assert.equal(d.you.stats.draws, 3);
});

test('the opponent sees a new action only after a reaction delay', () => {
  const a = new Duel({ opponent: xaden }),
    b = new Duel({ opponent: xaden });
  const left = new Opponent(a),
    right = new Opponent(b);
  for (let i = 0; i < 19; i++) {
    const reaction = left.decide(a);
    assert.deepEqual(right.decide(b), reaction);
    a.tick({ ...neutral(), power: i === 0 }, reaction);
    b.tick(neutral(), reaction);
  }
  assert.equal(a.you.move, 'rush');
  assert.ok(left.delay > a.time);
});

test('save restores a checkpoint, recovers from corruption and rejects invalid IDs', () => {
  const data = journal(true);
  data.campaign = start(379);
  assert.equal(key, 'the-challenges.v1');
  assert.deepEqual(restore(JSON.stringify(data)), data);
  assert.deepEqual(restore('{bad'), journal());
  const broken = restore(
    JSON.stringify({ free: { player: -1 }, campaign: { ...data.campaign, week: 5 }, settings: { volume: 9 } })
  );
  assert.equal(broken.campaign, null);
  assert.equal(broken.free.player, 0);
  assert.equal(broken.settings.volume, 1);
});
