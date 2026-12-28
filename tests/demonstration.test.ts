import assert from 'node:assert/strict';
import { test } from 'node:test';

import { demonstration } from '../src/game/demonstration';

test('all four Training previews demonstrate a successful exchange', () => {
  const partners = { rush: 11, guard: 1, escape: 3, disarm: 12 };
  for (const lesson of Object.keys(partners) as Array<keyof typeof partners>) {
    const clip = demonstration(lesson, partners[lesson], false);
    const { duel } = clip;
    let ticks = 0;
    while (!clip.next()) {
      assert.ok(++ticks < 900);
      assert.ok(clip.progress() >= 0 && clip.progress() < 1);
    }
    assert.equal(clip.progress(), 1);
    assert.equal(duel.you.stats.damage, 0);
    if (lesson === 'guard') assert.equal(duel.you.stats.parries, 1);
    if (lesson === 'escape') assert.equal(duel.you.stats.escapes, 1);
    if (lesson === 'rush') assert.deepEqual(duel.result, { win: true, cause: 'submission' });
    if (lesson === 'disarm') assert.equal(duel.rival.stats.lost, 1);
    const pose = demonstration(lesson, partners[lesson], true);
    assert.ok(pose.progress() > 0 && pose.progress() < 1);
    assert.equal(pose.duel.result, null);
  }
});
