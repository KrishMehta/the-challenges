import assert from 'node:assert/strict';
import test from 'node:test';

import { matchRules, start } from '../src/game/campaign';
import { Duel, type Rules } from '../src/game/duel';
import { heavy, imogen, neutral, xaden } from '../src/game/fighters';
import { step } from '../src/game/frame';
import { Opponent } from '../src/game/opponent';
import { SimpleSparring, type Drill } from '../src/game/simple';
import { journal, restore } from '../src/save';

function bout(rules: Partial<Rules>, lesson?: Drill) {
  const d = new Duel(rules);
  const simple = (d.simple = new SimpleSparring(d.rules.difficulty, lesson));
  const brain = new Opponent(d, lesson);
  return { d, simple, brain };
}

// Only react to the same prompts the HUD displays, after a human delay.
// Never steer, inspect an opponent's attack timing or use a third button.
function follow({ d, simple, brain }: ReturnType<typeof bout>, delay: number) {
  const cues: ReturnType<typeof simple.prompt>[] = [];
  let held = false;
  for (let i = 0; i < 18 / step && !d.result; i++) {
    cues.push(simple.prompt(d));
    const cue = cues[i - delay];
    const p = neutral();
    p.guard = cue === 'guard' || cue === 'escape' || (cue === 'wait' && simple.lesson !== 'escape');
    p.striking = cue === 'ready' || cue === 'counter' || cue === 'pin';
    p.strike = p.striking && !held;
    held = p.striking;
    d.tick(p, brain.decide(d));
    if (simple.lesson === 'guard' && d.you.stats.parries) break;
    if (simple.lesson === 'disarm' && d.rival.stats.lost) break;
    if (simple.lesson === 'escape' && !d.grip && d.you.stats.escapes) break;
  }
  return d;
}

test('old saves get Simple sparring without losing progress and Classic persists', () => {
  const data = journal();
  data.campaign = start(783);
  data.settings.difficulty = 2;
  data.record.played = 9;
  const saved = JSON.stringify(data, (key, value) => (key === 'simple' ? undefined : value));
  assert.deepEqual(restore(saved), data);
  assert.equal(data.settings.simple, true);
  data.settings.simple = false;
  assert.deepEqual(restore(JSON.stringify(data)), data);
});

test('a single tap closes the starting gap for one hit and holding chains into a pin', () => {
  for (const held of [false, true]) {
    const { d } = bout({ opponent: imogen });
    for (let i = 0; i < 7 / step && !d.result; i++) d.tick({ ...neutral(), strike: i === 0, striking: held });
    if (!held) {
      assert.equal(d.you.stats.strikes, 1);
      assert.equal(d.you.stats.contacts, 1);
      assert.equal(d.grip, null);
    } else {
      assert.ok(d.you.stats.contacts >= 2);
      assert.deepEqual(d.result, { win: true, cause: 'submission' });
    }
  }
});

test('all campaign opponents can be beaten using just the delayed prompts at default difficulty', () => {
  for (let week = 0; week <= 4; week++) {
    for (const delay of [45, 72]) {
      const c = start(231);
      c.week = week;
      c.strain = week ? 0.31 : 0;
      const d = follow(bout(matchRules(c, 1)), delay);
      assert.equal(d.result?.win, true, 'week ' + week + ' at delay ' + delay);
      if (d.final) assert.ok(d.result?.cause === 'balance' || d.result?.cause === 'escape');
    }
  }
});

test('all training exercises work without direction inputs or an extra grapple button', () => {
  for (const [lesson, opponent] of [
    ['rush', heavy],
    ['guard', 1],
    ['escape', 3],
    ['disarm', 12]
  ] as const) {
    const d = follow(bout({ opponent, drill: true, armed: lesson === 'disarm', difficulty: 0 }, lesson), 60);
    if (lesson === 'guard') assert.equal(d.you.stats.parries, 1);
    if (lesson === 'disarm') assert.equal(d.rival.stats.lost, 1);
    if (lesson === 'escape') {
      assert.equal(d.you.stats.escapes, 1);
      assert.equal(d.grip, null);
    }
    if (lesson === 'rush') {
      assert.equal(d.you.stats.slips, 1);
      assert.equal(d.you.stats.counters, 1);
      assert.deepEqual(d.result, { win: true, cause: 'submission' });
    }
  }
});

test('a guard tap covers the telegraph and a new Strike can overlap a held Guard', () => {
  for (const overlap of [false, true]) {
    const { d, simple, brain } = bout({ opponent: heavy });
    let guard = false,
      attack = false;
    for (let i = 0; i < 9 / step && !d.result; i++) {
      const cue = simple.prompt(d);
      const p = neutral();
      p.guard = (!guard && cue === 'guard') || (guard && overlap);
      guard ||= p.guard;
      p.strike = !attack && cue === 'counter';
      attack ||= p.strike;
      p.striking = attack;
      d.tick(p, brain.decide(d));
    }
    assert.equal(d.you.stats.damage, 0);
    assert.deepEqual(d.result, { win: true, cause: 'submission' });
  }
});

test('Guard breaks a pin after a late reaction but an idle player earns no escape', () => {
  for (const assist of [false, true]) {
    const { d, brain } = bout({ opponent: 3, drill: true, difficulty: 0 }, 'escape');
    for (let i = 0; i < 13 / step && !d.result && !d.you.stats.escapes; i++) {
      const guard = assist && d.grip?.phase === 'pin' && d.grip.age > 0.85;
      d.tick({ ...neutral(), guard }, brain.decide(d));
    }
    if (assist) assert.equal(d.you.stats.escapes, 1);
    else assert.deepEqual(d.result, { win: false, cause: 'submission' });
  }
  const { d, brain } = bout({ opponent: xaden, armed: true, lesson: true, difficulty: 0 });
  for (let i = 0; i < 18 / step && !d.result; i++) d.tick(neutral(), brain.decide(d));
  assert.equal(d.you.stats.escapes, 0);
  assert.equal(d.result, null);
});

test('drawing a dagger keeps Strike on the blade until the instructor stops the bout', () => {
  const { d, brain } = bout({ opponent: heavy, armed: true, seed: 42, strain: 0.22 });
  for (let i = 0; i < 9 / step && !d.result; i++) {
    const p = { ...neutral(), draw: i === 0, strike: i === 48, striking: i >= 48 };
    d.tick(p, brain.decide(d));
  }
  assert.equal(d.you.stats.draws, 1);
  assert.equal(d.you.stats.lost, 0);
  assert.equal(d.grip, null);
  assert.deepEqual(d.result, { win: true, cause: 'stoppage' });
});

test('retreat cancels an approach and Classic keeps manual range and single presses', () => {
  const { d } = bout({ opponent: 1 });
  d.tick({ ...neutral(), strike: true });
  const start = d.distance;
  for (let i = 0; i < 24; i++) d.tick({ ...neutral(), y: -1 });
  for (let i = 0; i < 220; i++) d.tick(neutral());
  assert.equal(d.you.stats.strikes, 0);
  assert.ok(d.distance > start);
  d.simple = undefined;
  for (let i = 0; i < 220; i++) d.tick({ ...neutral(), strike: i === 0, striking: true });
  assert.equal(d.you.stats.strikes, 1);
  assert.equal(d.you.stats.misses, 1);
});
