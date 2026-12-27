import assert from 'node:assert/strict';

import { Duel } from '../src/game/duel';
import { first, neutral, type Move } from '../src/game/fighters';
import { step } from '../src/game/frame';
import { Opponent, pinSide } from '../src/game/opponent';
import { presets } from '../src/rider/pose';

// A deterministic balance probe. This driver can observe the animation
// names and the pin direction. It does not run in the game.
const guardAfter: Partial<Record<Move, number>> = { rush: 81, hook: 43, jab: 25, cross: 25, reach: 25, throw: 38 };
function simulate(player: number, opponent: number, armed: boolean, tactic: 'idle' | 'punch' | 'counter') {
  const d = new Duel({ player, opponent, armed, seed: 716 });
  const brain = new Opponent(d);
  let previous = '';
  let guard = 0;
  let reply = 0;
  for (let i = 0; i < 26 / step && !d.result; i++) {
    const p = neutral();
    const { grip, rival, you } = d;
    if (tactic === 'punch') {
      p.strike = i % 38 === 0;
      p.y = 1;
    } else if (tactic === 'counter') {
      if (grip) {
        previous = '';
        guard = reply = 0;
        p.hold = grip.top === you;
        p.guard = !p.hold;
        p.x =
          grip.phase === 'pin'
            ? pinSide(Math.max(0, grip.age - 0.23), grip.weak)
            : grip.phase === 'tie' && grip.age < 0.205
              ? 0
              : 1;
        p.evade = grip.phase === 'pin' && Math.abs(grip.age - 0.51) < 0.005;
      } else {
        if (previous !== rival.move) {
          previous = rival.move;
          const lag = guardAfter[rival.move];
          if (lag) guard = i + lag;
        }
        p.guard = !!guard && i >= guard && i < guard + 29;
        const opening = you.parry > 0 || rival.open > 0 || you.slip > 0;
        if (opening && !reply) reply = i + 25;
        if (!opening && reply && i > reply + 72) reply = 0;
        if (reply && i >= reply) {
          if (d.distance > 1.13 && i < reply + 44) p.y = 1;
          else {
            p.clinch = p.hold = true;
            reply = 0;
          }
        }
      }
    }
    d.tick(p, brain.decide(d));
  }
  return d;
}

let pairs = 0;
let wins = 0;
for (const player of presets.keys()) {
  for (const armed of [false, true]) {
    let longest = 0;
    for (const opponent of presets.keys()) {
      const id = [first(player), first(opponent), armed ? 'armed' : 'bare'].join(' ');
      const idle = simulate(player, opponent, armed, 'idle');
      const active = simulate(player, opponent, armed, 'counter');
      const punch = simulate(player, opponent, armed, 'punch');
      assert.equal(idle.result?.win, false, id + ' idle');
      assert.deepEqual(active.result, { win: true, cause: 'submission' }, id + ' counter');
      if (punch.result?.win) wins++;
      longest = Math.max(longest, active.time);
      pairs++;
    }
    console.log(
      first(player),
      armed ? 'armed' : 'bare',
      presets.length,
      'pairs. Longest counter bout',
      longest.toFixed(1),
      's'
    );
  }
}
console.log(pairs, 'matchups. Idle losses', pairs, 'counter submissions', pairs, 'repeated punch wins', wins);
