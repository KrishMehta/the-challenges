import assert from 'node:assert/strict';
import test from 'node:test';

import { Duel } from '../src/game/duel';
import { heavy, duelist, neutral, wrestler } from '../src/game/fighters';
import { Opponent } from '../src/game/opponent';
import { Observation } from '../src/game/scouting';

test('a fresh opponent can frame against an unsupported walking grip', () => {
  for (const opponent of [6, heavy, duelist, wrestler, 14]) {
    for (const seed of [1, 8, 17, 42, 75, 198, 1968, 82312]) {
      const d = new Duel({ opponent, armed: opponent !== 6, strain: opponent === 6 ? 0 : 0.21, seed });
      const partner = new Opponent(d);
      const start = 80 + (seed % 26);
      for (let i = 0; i < 1080 && !d.result; i++)
        d.tick({ ...neutral(), x: i < start ? 0 : 1, y: 1, hold: i >= start, clinch: i === start }, partner.decide(d));
      assert.ok(!d.result?.win);
    }
  }
});

test('a cut gives the opponent time to cover before another automatic cross', () => {
  for (const opponent of [0, 2, 6, 8, heavy, duelist, wrestler, 14]) {
    const d = new Duel({ opponent, armed: true, seed: 37, strain: 0.195 });
    const partner = new Opponent(d);
    for (let i = 0; i < 1200 && !d.result; i++)
      d.tick({ ...neutral(), y: 1, draw: i === 0, strike: i > 55 && i % 52 === 0 }, partner.decide(d));
    assert.ok(!d.result?.win);
  }
});

test('the notebook follows visible movement and credits the actual response', () => {
  for (const opponent of [heavy, duelist, wrestler]) {
    for (const respond of [false, true]) {
      const d = new Duel({ opponent, armed: true, seed: 17 });
      const partner = new Opponent(d);
      const note = new Observation();
      const waiting = note.reminder(d);
      const cues = new Set<string>();
      for (let i = 0; i < 540 && !d.result; i++) {
        const p = neutral(),
          r = d.rival;
        if (respond) {
          if (r.move === 'rush' && r.age > 0.56 && r.age < 0.58) {
            p.x = 1;
            p.evade = true;
          }
          if (
            (r.move === 'cross' && r.age > 0.15) ||
            (r.move === 'reach' && r.age > 0.115) ||
            (r.move === 'jab' && r.age > 0.04)
          )
            p.guard = true;
        }
        d.tick(p, partner.decide(d));
        note.update(d);
        cues.add(note.reminder(d));
        if (note.applied) break;
      }
      const signal =
        opponent === heavy ? 'His boot plants' : opponent === duelist ? 'The blade comes forward' : 'Both hands reach';
      assert.notEqual(waiting, signal);
      assert.ok(cues.has(signal), Array.from(cues).join(','));
      assert.equal(Boolean(note.applied), respond, 'opponent ' + opponent);
    }
  }
});
