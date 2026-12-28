import type { Drill } from '../menus';
import { Duel } from './duel';
import { neutral } from './fighters';
import { Opponent, pinSide } from './opponent';

// Short input recordings at the same 120 Hz used by the playable drill.
// The pause on each exchange is outside the simulation clock.
const marks = {
  rush: { start: 91, still: 219, end: 623 },
  guard: { start: 109, still: 265, end: 372 },
  escape: { start: 174, still: 552, end: 761 },
  disarm: { start: 86, still: 362, end: 470 }
};
export function demonstration(lesson: Drill, opponent: number, reduced: boolean) {
  const duel = new Duel({ opponent, drill: true, difficulty: 0, armed: lesson === 'disarm' });
  const partner = new Opponent(duel, lesson);
  const { start, still, end } = marks[lesson];
  let tick = 0;
  function next() {
    const input = neutral();
    if (lesson === 'rush') {
      input.x = (tick >= 171 && tick < 188) || tick >= 243 ? 1 : 0;
      input.evade = tick === 171;
      input.clinch = tick === 243;
      input.hold = tick >= 243;
    }
    if (lesson === 'guard') input.guard = tick >= 238 && tick < 284;
    if (lesson === 'disarm') input.guard = tick >= 326 && tick < 369;
    const h = duel.grip;
    if (lesson === 'escape' && h?.phase === 'pin' && h.age > 0.38) {
      input.guard = true;
      input.x = pinSide(h.age, h.weak);
      input.evade = h.age > 0.58;
    }
    if (duel.result) duel.settle();
    else duel.tick(input, partner.decide(duel));
    tick++;
    return tick >= end;
  }
  while (tick < (reduced ? still : start)) next();
  return { duel, next, progress: () => (tick - start) / (end - start) };
}
