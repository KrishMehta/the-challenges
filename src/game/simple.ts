import type { Difficulty, Duel } from './duel';
import { attacks, type Input } from './fighters';
import { pinSide } from './opponent';

type Prompt = 'ready' | 'guard' | 'counter' | 'pin' | 'escape' | 'wait' | 'rise' | 'down';
export type Drill = 'rush' | 'guard' | 'escape' | 'disarm';

// Times in seconds, from Cadet to Wingleader. The last value scales
// pressure during the first part of a pin, giving time to react.
const assistance = [
  { firstDelay: 1.2, warning: 0.86, opening: 1.65, grace: 0.4, pinPressure: 0.42 },
  { firstDelay: 0.8, warning: 0.72, opening: 1.35, grace: 0.22, pinPressure: 0.56 },
  { firstDelay: 0.3, warning: 0.49, opening: 0.9, grace: 0.04, pinPressure: 0.82 }
] as const;

export const finishBalance = 0.51;

function incoming(d: Duel) {
  const r = d.rival;
  return (attacks.has(r.move) && !r.hit) || d.loose.some(a => a.by === r && a.live);
}

function opening(d: Duel) {
  return (
    d.you.slip > 0 ||
    d.you.parry > 0 ||
    (d.rival.open > 0.03 && (d.rival.move !== 'stagger' || d.rival.balance < finishBalance))
  );
}

// Translate two buttons into ordinary movement and actions. The duel still
// decides what makes contact, who has leverage and when a submission counts.
export class SimpleSparring {
  private queuedUntil = 0;
  private braceUntil = 0;
  private gripUntil = 0;
  private switching = false;

  readonly tuning;

  constructor(
    difficulty: Difficulty,
    readonly lesson?: Drill
  ) {
    this.tuning = assistance[difficulty];
  }

  prompt(d: Duel): Prompt {
    const h = d.grip;
    if (h) {
      if (h.phase === 'rise' || h.phase === 'down') return h.phase;
      return h.top === d.you ? 'pin' : 'escape';
    }
    if (this.lesson === 'escape') return 'wait';
    if (incoming(d)) return 'guard';
    if (this.lesson === 'guard' || this.lesson === 'disarm') return 'wait';
    if (opening(d) || d.you.move === 'reach') return 'counter';
    return this.lesson ? 'wait' : 'ready';
  }

  committed(d: Duel) {
    this.queuedUntil = 0;
    this.gripUntil = d.time + 0.72;
  }

  controls(d: Duel, raw: Input): Input {
    const { you, rival, grip, time } = d;
    const p = { ...raw, strike: false };
    // Count a new press during the handover, even if Guard is still down.
    if (raw.strike) {
      this.queuedUntil = time + (d.distance > 1.2 ? 1.45 : 0.5);
      this.switching = raw.guard && opening(d);
      this.braceUntil = 0;
    }
    if (!raw.guard || (!raw.striking && time >= this.queuedUntil)) this.switching = false;
    if (this.switching && !grip) p.guard = false;
    if (p.guard) {
      this.queuedUntil = 0;
      const remaining = incoming(d) ? rival.wind - rival.age : 0;
      this.braceUntil = time + Math.max(0.32, remaining + 0.26);
    } else if (raw.striking && !incoming(d)) this.braceUntil = 0;
    if (grip) {
      this.queuedUntil = 0;
      const pin = grip.phase === 'pin';
      if (grip.top === you) {
        if (raw.strike) this.gripUntil = time + 0.72;
        p.hold ||= raw.striking || time < this.gripUntil;
        if (p.hold) p.x = pin ? pinSide(grip.age, grip.weak) : 1;
      } else if (time < this.braceUntil) {
        p.guard = true;
        p.x = pin ? pinSide(grip.age, grip.weak) : -grip.entrySide || 1;
        p.evade = pin && grip.age > 0.3;
      }
      return p;
    }

    // A deliberate manual move replaces any buffered tap.
    if (p.evade || p.clinch || p.power || p.fake || p.draw || p.toss || p.tap || p.y < -0.25) {
      this.queuedUntil = 0;
      return p;
    }
    if (time < this.braceUntil) {
      p.guard = true;
      you.reachBuffer = 0;
      // Commit to the sidestep after the charging fighter has planted.
      const left = rival.wind - rival.age;
      if (rival.move === 'rush' && !rival.hit && left < 0.24 && left > -0.05 && you.move === 'ready') {
        p.evade = true;
        p.x = p.x < 0 ? -1 : 1;
      }
      return p;
    }
    if (!raw.striking && time >= this.queuedUntil) return p;
    // A parry breaks the combination. Guard is still available against the reply.
    if (rival.parry > 0 && you.open > 0) return p;
    // Let the blade clear before the next cut. An actual opening still
    // permits an immediate finish, as does a well-timed counter.
    if (you.drawn >= 0 && rival.move === 'stagger' && !opening(d)) return p;
    const finish = opening(d) && you.drawn < 0;
    const range = finish ? 1.04 : you.drawn >= 0 ? 1.17 : 0.96;
    if (d.distance > range) {
      p.y = 1;
    } else if (finish && (you.move === 'ready' || you.hit || you.move === 'evade')) {
      p.clinch = p.hold = true;
    } else if (you.chain >= 2 && you.drawn < 0) {
      // Finish the one-two with a hook before repeated jabs exhaust the stance.
      p.power = true;
    } else {
      p.strike = true;
    }
    return p;
  }
}
