import { type Duel } from './duel';
import { attacks, neutral, type Input, type Move, xaden } from './fighters';
import { clamp, step } from './frame';

export type Exercise = 'fight' | 'rush' | 'escape' | 'guard' | 'disarm' | 'open' | 'watch';
type Intent = 'rush' | 'cut' | 'jab' | 'hook' | 'bait' | 'tie' | 'cast' | 'read';

export const habits = [
  'Draws on the retreat. Press inside the throw.',
  'A quick jab, then a right. Catch the second hand.',
  'Offers a false opening before the hook.',
  'Waits for a long guard before closing.',
  'Charges twice. He turns slowly if he misses.',
  'Keeps his weight back and answers your reach.',
  'Crowds your lead foot. Her right shoulder drops before she drives.',
  'Switches from a short hook to a low clinch.',
  'Remembers a repeated entry and takes the wrist.',
  'Long stride, heavy right. Step toward the outside.',
  'Holds the middle and waits for you to tire.',
  'His shoulder dips. Wait for his boot to plant, then move across the rush.',
  'The first twitch is a feint. Watch the blade hand come back before the thrust.',
  'He reaches after the jab. Keep a hand free and turn out of the grip.',
  'Two fast straights. He leaves his lead side open on the second.'
];

const patterns: Intent[][] = [
  ['cut', 'cast', 'jab', 'tie'],
  ['jab', 'hook', 'tie', 'rush'],
  ['bait', 'hook', 'cut', 'jab', 'tie'],
  ['tie', 'jab', 'tie', 'hook'],
  ['rush', 'rush', 'hook', 'tie'],
  ['read', 'jab', 'tie', 'cut'],
  ['rush', 'jab', 'hook', 'tie'],
  ['hook', 'tie', 'jab', 'cut'],
  ['read', 'tie', 'bait', 'hook', 'tie'],
  ['rush', 'hook', 'cut', 'tie'],
  ['jab', 'read', 'rush', 'hook', 'tie'],
  ['rush', 'hook', 'rush', 'tie'],
  ['bait', 'cut', 'cast', 'jab', 'tie'],
  ['jab', 'tie', 'tie', 'hook'],
  ['jab', 'jab', 'hook', 'tie']
];
const practice: Partial<Record<Exercise, Intent[]>> = {
  rush: ['rush'],
  escape: ['tie'],
  guard: ['hook'],
  disarm: ['cut'],
  open: ['read', 'jab'],
  watch: ['jab', 'rush', 'hook']
};

type Read = {
  at: number;
  move: Move;
  distance: number;
  guard: number;
  blade: boolean;
  repeats: number;
  open: boolean;
  angle: number;
  fatigue: number;
  outside: boolean;
};
const actions: Partial<Record<Intent, keyof Pick<Input, 'power' | 'strike' | 'fake' | 'clinch' | 'toss'>>> = {
  rush: 'power',
  cut: 'strike',
  jab: 'strike',
  hook: 'power',
  bait: 'fake',
  tie: 'clinch',
  cast: 'toss'
};

export function pinSide(age: number, weak: number) {
  return (age > 1.69 && age < 3.37 ? -1 : 1) * weak;
}

// The decision loop can only see a time-delayed record of the other body.
// The second fighter runs through the same movement and contact code as Violet.
export class Opponent {
  private history: Read[] = [];
  private seen: Read | null = null;
  private lastMove: Move = 'ready';
  private observed = -10;
  private pattern: Intent[];
  private turn = 0;
  private next = 0;
  private defend = 0;
  private readyAt = 0;
  private spent = false;
  private reset = false;
  private state: number;
  private foot = 1;
  private slow = 0;
  private lastThreat = -4;
  private repeatUntil = 0;
  private replyUntil = 0;
  private attackDelay = 0;
  private afterFeint = 0;
  reads = 0;
  readonly delay: number;
  readonly exercise: Exercise;

  constructor(duel: Duel, exercise: Exercise = 'fight') {
    this.exercise = exercise;
    this.state = duel.rules.seed * 1263 + duel.rival.id * 2267 + 871;
    this.pattern = practice[exercise] ?? patterns[duel.rival.id];
    this.foot = duel.rival.id % 2 === 0 ? -1 : 1;
    this.delay =
      [0.338, 0.254, 0.18][duel.rules.difficulty] +
      (duel.rules.tired ? 0.082 : 0) -
      (duel.rival.id === xaden ? 0.028 : 0);
    this.next = exercise === 'fight' ? (duel.final ? 1.295 : 1.006) : 0.842;
    if (duel.simple && exercise === 'fight') this.next += duel.simple.tuning.firstDelay;
  }

  private random() {
    this.state = (Math.imul(this.state, 1664525) + 1013904223) >>> 0;
    return this.state / 4294967296;
  }

  private record(d: Duel) {
    const { time: t, you: f } = d;
    if (t - this.observed >= 0.033) {
      const a = f.pos.clone().sub(d.rival.pos);
      this.history.push({
        at: t,
        move: f.move,
        distance: d.distance,
        guard: f.guardAge,
        blade: f.drawn >= 0,
        repeats: d.repeats,
        open: f.open > 0,
        angle: Math.atan2(-a.x, -a.z),
        fatigue: f.fatigue,
        outside: f.pos.length() > 3.05
      });
      this.observed = t;
    }
    while (this.history.length && this.history[0].at <= t - this.delay) this.seen = this.history.shift()!;
  }

  private ground(d: Duel, input: Input) {
    const h = d.grip!;
    const pin = h.phase === 'pin';
    const us = h.top === d.rival;
    this.reset = true;
    if (h.phase === 'tie') {
      if (us) {
        input.hold = true;
        if (h.age > this.delay * 0.67) input.x = this.foot;
      } else if (h.age > this.delay + 0.138 && !h.counter && this.exercise === 'fight') {
        input.x = -this.foot;
        // A fresh opponent can frame against a walk-in grab. A clean
        // counter, a heavy exchange or fatigue changes that response.
        input.guard =
          d.rules.difficulty === 2 ||
          d.final ||
          (d.rules.difficulty === 1 && d.rival.balance > 0.82 && d.rival.fatigue < 0.5);
      }
    }
    if (pin) {
      const sign = pinSide(Math.max(0, h.age - this.delay), h.weak);
      if (us) {
        input.hold = true;
        if (h.age > this.delay) input.x = sign * (d.final ? 0.49 : 0.832 + d.rules.difficulty * 0.082);
      } else if (this.exercise === 'fight' && h.age > this.delay + 0.19) {
        input.x = sign * clamp(0.43 + d.rules.difficulty * 0.231 - h.under.fatigue * 0.351);
        input.guard = h.age > 2.1;
      }
    }
    return input;
  }

  decide(d: Duel) {
    const a = neutral(),
      t = d.time,
      f = d.rival;
    if (d.result) return a;
    if (d.grip) return this.ground(d, a);
    if (this.reset) {
      this.reset = false;
      this.next = t + 0.824;
      this.defend = 0;
      this.history.length = 0;
      this.seen = null;
      this.foot *= -1;
      this.replyUntil = 0;
      this.readyAt = t + 0.298;
    }
    this.record(d);
    const seen = this.seen;
    if (!seen) return a;
    const spar = this.exercise === 'fight';
    const aware = f.style === 'read',
      level = d.rules.difficulty;
    const d0 = seen.distance;
    const repeated = seen.repeats > 1;
    const threat = attacks.has(seen.move);
    const danger = threat || seen.move === 'feint';
    const grace = d.simple?.tuning.grace ?? 0;
    const lapse = clamp(0.42 - level * 0.118 + (f.fatigue - 0.32) * 0.36 - (aware ? 0.328 : 0) + grace, 0.048, 0.71);
    if ((spar || this.exercise === 'open') && seen.move !== this.lastMove && danger && t > this.lastThreat + 0.21) {
      this.lastThreat = t;
      if (repeated && threat) {
        this.reads++;
        this.repeatUntil = t + 1.27;
      }
      if (
        (this.random() > lapse || (repeated && aware)) &&
        (d0 < 1.792 || seen.move === 'rush' || seen.move === 'throw')
      ) {
        this.defend = t + (seen.move === 'rush' ? 0.87 : 0.378);
        if (seen.move === 'feint') {
          this.afterFeint = t + 0.71;
          this.defend = t + 0.155;
          this.readyAt = t + 0.443;
        } else if ((repeated && aware) || (seen.blade && aware)) {
          this.replyUntil = t + 1.05;
        } else if (f.style === 'duel' && this.random() < 0.46 && f.cooldown <= 0 && f.move === 'ready') {
          a.evade = true;
          a.x = this.foot;
          this.foot *= -1;
        }
      }
    }
    this.lastMove = seen.move;
    if (f.move !== 'ready') {
      this.spent = true;
      return a;
    }
    if (d.simple && f.open > 0) return a;
    if (this.spent) {
      this.spent = false;
      const lag = [0.522, 0.319, 0.145][level] + this.random() * 0.236 + 0.284 * f.fatigue;
      this.readyAt = Math.max(this.readyAt, t + (this.attackDelay || lag) + grace);
      this.attackDelay = 0;
    }
    if (spar && level > 0 && seen.blade && f.balance < 0.77 && f.sinceAction < 0.76) {
      // Recover behind the forearms after a cut, then look for an exit.
      a.guard = true;
      return a;
    }
    if (this.afterFeint > t) f.open = Math.max(f.open, 0.052);
    const inRange = d0 < 1.202;
    const answer = spar && (seen.open || f.parry > 0.06 || f.slip > 0.01 || this.replyUntil > t);
    const canReach = answer && d0 < 1.28 && t > this.next - 0.36;
    if (this.defend > t && !canReach && !a.evade) {
      a.guard = true;
      if (d0 > 1.58 && seen.move !== 'rush') a.y = 0.49;
      return a;
    }
    if (a.evade) return a;
    if (aware && this.repeatUntil > t && threat && f.parry <= 0 && d0 < 1.54 && t - this.lastThreat < 0.34) {
      a.guard = true;
      return a;
    }
    if (canReach && (aware || f.parry > 0 || this.random() > 0.41)) {
      a.clinch = a.hold = true;
      this.replyUntil = 0;
      this.next = t + 0.496;
      return a;
    }
    let plan = this.pattern[this.turn % this.pattern.length];
    const practice = this.exercise !== 'fight';
    if (plan === 'cut' && f.blades.length === 0) plan = 'jab';
    if (plan === 'cast' && f.drawn < 0) plan = 'rush';
    if (spar && seen.guard > 0.79 && d0 < 1.31 && this.turn > 0) plan = 'tie';
    if (spar && this.repeatUntil > t && aware && this.afterFeint < t && inRange) plan = 'tie';
    if (plan === 'read') {
      if (t > this.next && t > this.readyAt) {
        this.turn++;
        this.next = t + 0.314;
      }
      a.guard = seen.blade || repeated;
      a.y = d0 > 1.21 ? 0.76 : 0;
      a.x = this.foot * 0.37;
      return a;
    }
    if (!practice && f.fatigue > 0.802 && t > this.slow && f.pos.length() < 2.65 && !d.final) {
      this.slow = t + 2.75;
      this.readyAt = t + 0.727;
    }
    if (t < Math.max(this.next, this.readyAt)) {
      if (spar && t > 0.536) {
        if (d0 < 0.821 && f.pos.length() < 2.85) a.y = -0.634;
        if (d0 > 2.149 && plan !== 'rush' && plan !== 'cast') a.y = 0.598;
        if (t > 1.116) a.x = this.foot * 0.32;
        a.guard = aware && this.repeatUntil > t;
      }
      return a;
    }
    if (plan === 'cut' && f.drawn === -1 && f.blades.length) {
      a.draw = true;
      this.attackDelay = 0.412;
      return a;
    }
    const range =
      this.exercise === 'guard'
        ? 1.56
        : plan === 'rush'
          ? 2.407
          : plan === 'cast'
            ? 3.641
            : plan === 'cut'
              ? 1.301
              : plan === 'bait'
                ? 1.683
                : 1.019;
    if (d0 > range) {
      a.y = answer ? 0.98 : 0.786;
      a.x = (f.style === 'duel' ? 0.283 : 0.127) * this.foot;
      return a;
    }
    if (plan === 'rush' && d0 < 1.83 && f.pos.length() < 3.22) {
      a.y = -0.841;
      return a;
    }
    if (plan === 'rush' && d0 < 1.65) plan = 'hook';
    if (plan === 'cast' && d0 < 1.96 && f.pos.length() < 3.119) {
      a.y = -0.784;
      return a;
    }
    if (plan === 'cast' && d0 < 1.41) plan = 'cut';
    const action = actions[plan];
    if (action) a[action] = true;
    a.hold = a.clinch;
    this.turn++;
    if (plan === 'bait') this.attackDelay = 0.115;
    else if (plan === 'jab' && f.style === 'snare') this.attackDelay = 0.129;
    else if (practice) this.attackDelay = 0.672;
    if (this.random() > 0.56) this.foot *= -1;
    return a;
  }
}
