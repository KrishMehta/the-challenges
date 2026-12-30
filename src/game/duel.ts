import type { Vector3 } from 'three';

import { attacks, fighter, neutral, pose, type Fighter, type Input, type Move, xaden } from './fighters';
import {
  clamp,
  delta,
  ease,
  front,
  ground,
  heading,
  mix,
  right,
  sides,
  step,
  sweep,
  turn,
  v,
  type Side
} from './frame';
import { lock, onMat, phase, releaseTime, reverse, riseTime, tapOnMat, type Grip } from './grapple';
import { fadeFrom, standing, stepFeet } from './motion';
import { finishBalance, type SimpleSparring } from './simple';
import { beltHilt, bladeLength, heldBlade, sockets } from './weapons';

const { abs, max, min, sin, PI } = Math;
export type Difficulty = 0 | 1 | 2;
export const escapeSpace = 0.591;
export type Rules = {
  player: number;
  opponent: number;
  armed: boolean;
  lesson: boolean;
  difficulty: Difficulty;
  tired: boolean;
  drill: boolean;
  strain: number;
  seed: number;
};
export const standard: Rules = {
  player: 0,
  opponent: 11,
  armed: false,
  lesson: false,
  difficulty: 1,
  tired: false,
  drill: false,
  strain: 0,
  seed: 1
};
export type Cause = 'submission' | 'knockout' | 'stoppage' | 'yield' | 'escape' | 'balance';
export type Result = { win: boolean; cause: Cause };
export type Beat =
  | 'scrape'
  | 'step'
  | 'breath'
  | 'swing'
  | 'punch'
  | 'block'
  | 'parry'
  | 'clinch'
  | 'fall'
  | 'escape'
  | 'tap'
  | 'cheer'
  | 'draw'
  | 'throw'
  | 'clatter'
  | 'disarm'
  | 'bell'
  | 'miss'
  | 'slip'
  | 'guard'
  | 'overreach'
  | 'reversal'
  | 'catch'
  | 'release'
  | 'warn'
  | 'feint'
  | 'hurt'
  | 'close'
  | 'learned';
export type Event = { kind: Beat; by: Fighter; value: number };
export type Flying = {
  by: Fighter;
  slot: number;
  p: Vector3;
  velocity: Vector3;
  axis: Vector3;
  age: number;
  live: boolean;
  settling: boolean;
  landed: boolean;
};

// Appearance follows effort and contact with the leather. A flush builds
// over several breaths. Chalk stays on a shoulder after the rider stands.
function wear(f: Fighter) {
  const effort = clamp(f.fatigue * 1.31 + 0.32 * f.form.breath + 0.12 * f.form.strain);
  f.heat += (effort - f.heat) * step * (effort > f.heat ? 1.26 : 0.102);
  const low = f.form.hip.y / f.scale;
  const shoulder = Math.min(f.points.shoulders[0].y, f.points.shoulders[1].y) / f.scale;
  f.chalk = Math.min(1, f.chalk + step * 3.48 * (1 - ease(0.16, 0.315, shoulder)));
  f.scuff = Math.min(1, f.scuff + step * 1.9 * (1 - ease(0.41, 0.556, low)));
}

export class Duel {
  readonly rules: Rules;
  simple?: SimpleSparring;
  readonly you: Fighter;
  readonly rival: Fighter;
  readonly events: Event[] = [];
  readonly loose: Flying[] = [];
  grip: Grip | null = null;
  result: Result | null = null;
  time = 0;
  tapTime = 0;
  reaction = 0;
  previous = '';
  repeats = 0;
  constructor(options: Partial<Rules> = {}) {
    const r = (this.rules = { ...standard, ...options });
    this.you = fighter(r.player, 1.124, 0, r.armed ? 3 : 0);
    this.rival = fighter(r.opponent, -1.124, Math.PI, r.armed && !r.lesson ? 2 : 0);
    this.you.heat = this.you.fatigue = r.strain;
    this.rival.heat = this.rival.fatigue = r.tired ? 0.51 : 0;
    for (const f of [this.you, this.rival]) {
      stepFeet(f, 0, true);
      pose(f, standing(f));
    }
  }

  other(f: Fighter) {
    return f === this.you ? this.rival : this.you;
  }
  get distance() {
    return this.you.pos.distanceTo(this.rival.pos);
  }
  get final() {
    return this.rules.lesson && this.rival.id === xaden;
  }
  emit(kind: Beat, by: Fighter, value = 1) {
    this.events.push({ kind, by, value });
  }
  finish(winner: Fighter, cause: Cause) {
    if (this.result) return;
    this.result = { win: winner === this.you, cause };
    this.emit(cause === 'submission' || cause === 'yield' ? 'tap' : 'bell', this.other(winner));
  }

  private begin(f: Fighter, move: Move) {
    const rival = this.other(f);
    const reach = f.parry > 0 || f.slip > 0 || rival.open > 0;
    const cpu = f === this.rival;
    const slow = (cpu ? [1.28, 1, 0.9][this.rules.difficulty] : 1) * (1 + 0.21 * f.fatigue);
    const light = move === 'jab' || move === 'cross';
    if (light && f.chain >= 2) {
      // A long combination spends the base. The next hand comes from a
      // neutral stance, with enough recovery for an active answer.
      f.balance = clamp(f.balance - 0.178);
      f.open = max(f.open, 0.278);
    }
    f.chain = light ? f.chain + 1 : 0;
    f.move = move;
    f.age = 0;
    f.hit = false;
    f.evaded = false;
    f.hitTime = 0;
    f.deflection = 0;
    f.locked = false;
    f.sinceAction = 0;
    f.aim = heading(f.pos, rival.pos);
    f.focus = clamp((rival.scale / f.scale - 1) * 1.27, -0.217, 0.235);
    f.side = move === 'jab' ? -1 : 1;
    f.wind =
      {
        ready: 0,
        jab: 0.172,
        cross: 0.241,
        hook: 0.383,
        feint: 0.146,
        rush: 0.628,
        evade: 0,
        reach: reach ? 0.097 : 0.248,
        check: 0.258,
        draw: 0.184,
        throw: 0.334,
        stagger: 0
      }[move] * slow;
    if (light) f.wind += clamp((f.chain - 2) * 0.083, 0, 0.28);
    if (cpu && this.simple && attacks.has(move)) {
      const warning = this.simple.tuning.warning;
      f.wind = max(f.wind, warning + (move === 'rush' || move === 'hook' ? 0.19 : 0));
    }
    f.active = move === 'rush' ? 0.339 : move === 'hook' ? 0.23 : move === 'reach' ? 0.185 : 0.167;
    f.duration =
      f.wind +
      f.active +
      (move === 'rush' ? 0.567 : move === 'hook' ? 0.399 : move === 'reach' ? 0.324 : 0.224) +
      f.fatigue * 0.133;
    if (move === 'evade') f.duration = 0.407;
    if (move === 'draw') f.duration = 0.417;
    if (move === 'feint') f.duration = 0.356;
    if (move === 'stagger') f.duration = 0.501;
    if (move === 'rush' || move === 'hook') this.emit('scrape', f);
    if (move === 'reach' || move === 'throw') this.emit('breath', f);
    if (move === 'evade') this.emit('step', f);
    if (move === 'feint') {
      this.emit('feint', f);
      f.stats.feints++;
    }
    if (attacks.has(move)) {
      if (move !== 'reach') f.stats.strikes++;
      f.lastHand = f.side;
      if (move === 'rush' || move === 'hook') f.stats.heavy++;
      if (!cpu) {
        this.simple?.committed(this);
        const signature = move === 'cross' || move === 'jab' ? 'straight' : move;
        this.repeats = signature === this.previous ? this.repeats + 1 : 1;
        this.previous = signature;
      }
    }
    const cost =
      move === 'rush' ? 0.195 : move === 'hook' ? 0.145 : move === 'feint' ? 0.042 : move === 'draw' ? 0.024 : 0.089;
    if (move !== 'stagger') f.fatigue = clamp(f.fatigue + cost * (this.simple && !cpu ? 0.57 : 1));
    if (f.guard > 0.04 && f.blendTime <= 0) fadeFrom(f, 0.074);
    f.guard = 0;
    f.reachBuffer = 0;
  }

  private prepare(f: Fighter, input: Input) {
    const dt = step;
    for (const key of ['parry', 'slip', 'open', 'cooldown', 'reachBuffer', 'blendTime', 'impact'] as const)
      f[key] = max(0, f[key] - dt);
    f.time += dt;
    f.age += dt;
    f.sinceAction += dt;
    const cover = this.simple && f === this.you && input.guard && f.hit && f.age > f.wind + 0.12;
    if (f.move !== 'ready' && (f.age >= f.duration || cover)) {
      fadeFrom(f, 0.098);
      f.move = 'ready';
      f.age = 0;
      f.locked = false;
      f.hit = false;
    }
    f.steering = input.x;
    if (input.clinch) f.reachBuffer = 0.269;
    if (f.move === 'ready' && f.age > 0.453) f.chain = 0;
    const rival = this.other(f);
    const counter = rival.open > 0 || f.slip > 0 || f.parry > 0;
    const free = f.move === 'ready';
    const cancel = (f.move === 'evade' && f.age > 0.244) || (f.move === 'feint' && f.age > 0.227);
    const chain =
      attacks.has(f.move) &&
      f.hit &&
      f.open <= 0 &&
      f.chain < 3 &&
      f.fatigue < 0.73 &&
      f.age > f.wind + f.active * 0.98;
    if (free || cancel || chain) {
      if (f.reachBuffer > 0 && (free || counter || chain)) {
        if (!free) fadeFrom(f, 0.082);
        this.begin(f, 'reach');
      } else if (input.evade && free && f.cooldown <= 0) {
        f.dodge = input.x < -0.12 ? -1 : 1;
        const lateral = abs(input.x) > 0.12 || abs(input.y) < 0.12;
        f.dir.copy(lateral ? right(f.yaw).multiplyScalar(f.dodge) : front(f.yaw).multiplyScalar(input.y > 0 ? 1 : -1));
        this.begin(f, 'evade');
        f.cooldown = 0.522 + f.fatigue * 0.357;
      } else if ((input.power || input.strike) && (free || cancel || chain)) {
        if (!free) fadeFrom(f, 0.081);
        this.begin(
          f,
          input.power ? (this.distance > 1.46 ? 'rush' : 'hook') : f.drawn < 0 && f.lastHand > 0 ? 'jab' : 'cross'
        );
      } else if (input.fake && free) this.begin(f, 'feint');
      else if (input.draw && free && f.blades.length && f.drawn < 0) this.begin(f, 'draw');
      else if (input.toss && free && f.drawn >= 0) {
        if (this.distance < 1.28) this.emit('close', f);
        else this.begin(f, 'throw');
      }
    }
    const m = f.move;
    const guard = input.guard && m === 'ready';
    if (guard) {
      if (f.guardAge === 0) {
        f.freshGuard = f.offGuard >= 0.124;
        if (f.freshGuard) this.emit('guard', f);
      }
      f.guardAge += dt;
      f.offGuard = 0;
    } else {
      f.guardAge = 0;
      f.offGuard += dt;
    }
    f.guard = clamp(f.guard + dt * (guard ? (this.simple && f === this.you ? 16 : 8.67) : -7.9));
    if (m === 'ready') {
      const floor =
        f === this.you ? this.rules.strain * 0.68 * (1 - ease(4.5, 11, this.time)) : this.rules.tired ? 0.39 : 0;
      f.fatigue = max(floor, f.fatigue - dt * (guard ? 0.045 : 0.137));
      if (!f.open) f.balance = min(1, f.balance + dt * (guard ? 0.281 : 0.446) * (1 - 0.54 * f.fatigue));
    }
    if (m === 'draw' && f.age >= 0.18 && f.age - step < 0.18 && f.drawn < 0 && f.blades.length) {
      f.drawn = f.blades[0];
      f.stats.draws++;
      this.emit('draw', f);
    }
    if (attacks.has(m) && f.age >= f.wind && f.age - step < f.wind) this.emit('swing', f);
  }

  private advance(f: Fighter, input: Input) {
    const m = f.move,
      rival = this.other(f),
      target = heading(f.pos, rival.pos);
    const busy = attacks.has(m);
    const early = f.age < f.wind * (m === 'rush' ? 0.68 : 0.565);
    // Remember the step during the committed attack. A slow rush can
    // finish after the other fighter is free to dodge again.
    if (busy && !early && rival.move === 'evade') f.evaded = true;
    const travel = f.age - f.wind;
    if (m === 'ready' || m === 'feint' || m === 'draw' || (m === 'evade' && f.age > 0.175) || (busy && early))
      f.aim = target;
    if (m === 'reach' && f.age < 0.135) f.aim = target;
    if (m === 'throw' && early) f.tossPoint.copy(rival.points.sternum);
    const rotation = (m === 'stagger' ? 1.53 : m === 'reach' ? 16.5 : m === 'rush' ? 5.99 : 8.92) * step;
    if (m !== 'stagger') f.yaw += clamp(delta(f.aim - f.yaw), -rotation, rotation);
    const desired = v();
    let rate = 19;
    if (m === 'ready' || m === 'feint' || m === 'draw') {
      const speed = (1 - 0.51 * f.guard) * (1 - 0.36 * f.fatigue) * (m === 'ready' ? 1 : 0.53);
      desired
        .addScaledVector(right(f.yaw), input.x * 1.894)
        .addScaledVector(front(f.yaw), input.y * (input.y > 0 ? 2.256 : 1.68));
      desired.clampLength(0, 2.256).multiplyScalar(speed);
      if (this.distance < 0.69 && input.y > 0) desired.addScaledVector(front(f.yaw), -input.y * 2.23 * speed);
    } else if (m === 'evade') {
      const phase = clamp(f.age / 0.302);
      const speed = 4.87 * (1 - 0.21 * f.fatigue);
      desired.copy(f.dir).multiplyScalar(sin(phase * PI) * speed);
      rate = 37;
    } else if (busy && !f.hit && m !== 'throw') {
      const charge = m === 'rush';
      const grab = m === 'reach';
      const start = charge ? -0.059 : grab ? -0.078 : -0.062;
      const span = charge ? 0.506 : grab ? 0.319 : 0.26;
      const lunge = charge ? 1.836 : grab ? 0.412 : m === 'hook' ? 0.32 : 0.249;
      if (!f.locked && travel >= start) {
        f.locked = true;
        f.dir.copy(front(f.aim));
      }
      const advance = (sin(PI * clamp((travel - start) / span)) * lunge * PI) / (2 * span);
      desired.copy(front(f.aim)).multiplyScalar(advance * (1 - 0.12 * f.fatigue));
      rate = 31;
    } else if (m === 'stagger') {
      rate = 7.9;
    }
    f.vel.lerp(desired, 1 - Math.exp(-rate * step));
    f.pos.addScaledVector(f.vel, step).clampLength(0, 3.45);
  }

  private lose(f: Fighter, reason: 'strip' | 'throw' | 'catch', by: Fighter) {
    if (reason === 'throw' && f.drawn < 0) return;
    const slot = f.drawn >= 0 ? f.drawn : f.blades[0];
    if (slot == null) return;
    const held = f.drawn >= 0;
    const hilt = held ? heldBlade(f).base.clone() : beltHilt(f, slot);
    const axis = held ? heldBlade(f).axis : sockets[slot].axis.clone().applyQuaternion(f.form.pelvis);
    f.beltPull = 0;
    if (held && !this.grip) fadeFrom(f, 0.092);
    f.drawn = -1;
    f.blades.splice(f.blades.indexOf(slot), 1);
    const thrown = reason === 'throw';
    let velocity;
    if (thrown) {
      // Lock the target while the wrist is still drawn back. Once the
      // elbow starts forward the release cannot track a late sidestep.
      const target = f.tossPoint;
      const yaw = f.aim + clamp(delta(heading(hilt, target) - f.aim), -0.181, 0.181);
      const span = max(0.31, Math.hypot(target.x - hilt.x, target.z - hilt.z));
      const duration = max(0, span - bladeLength) / 11.6;
      velocity = front(yaw).multiplyScalar(span);
      velocity.y = clamp(target.y - hilt.y, -0.61 * span, 0.61 * span);
      velocity.normalize().multiplyScalar(11.6);
      velocity.y += 4.905 * duration;
    } else {
      velocity = right(f.yaw).multiplyScalar(2.8);
      velocity.y = 1.35;
    }
    this.loose.push({
      by: f,
      slot,
      p: hilt,
      velocity,
      axis: thrown ? velocity.clone().normalize() : axis,
      age: 0,
      live: thrown,
      settling: false,
      landed: false
    });
    if (thrown) {
      f.stats.throws++;
      this.emit('throw', f);
    } else {
      f.stats.lost++;
      this.emit('disarm', by, slot);
    }
  }

  private hurt(f: Fighter, by: Fighter, power: number, head: boolean) {
    const off = f.balance < 0.415 || f.open > 0.16 || f.fatigue > 0.82;
    f.balance = max(0, f.balance - power * 0.583);
    f.fatigue = clamp(f.fatigue + 0.071 * power);
    f.stats.damage++;
    f.open = max(0.31, power * 0.568);
    if (this.simple && f === this.rival && f.balance < finishBalance) f.open = this.simple.tuning.opening;
    f.staggerSide = by.side;
    f.vel.copy(front(by.yaw)).multiplyScalar(power * 2.16);
    fadeFrom(f, 0.06);
    this.begin(f, 'stagger');
    f.duration = 0.233 + 0.267 * power;
    f.impact = power * 0.21;
    this.reaction = 0.641;
    this.emit('punch', by, power);
    this.emit('hurt', f, power);
    if (this.final && f === this.rival && off && power > 0.72) {
      this.finish(by, 'balance');
    } else if (!this.final && head && off && power > 0.782) {
      this.grip = lock(by, f, 0.8, false);
      phase(this.grip, 'down');
    }
  }

  private grab(f: Fighter, target: Fighter) {
    const counter = target.open > 0 || f.parry > 0 || f.slip > 0;
    const defense = target.guard > 0.58;
    const advantage =
      (f.balance - target.balance) * 0.47 + (target.fatigue - f.fatigue) * 0.273 + (f.scale - target.scale) * 0.78;
    const trained = this.rules.drill ? (f === this.you ? 0.148 : -0.12) : 0;
    const edge = clamp((counter ? 0.568 : defense ? 0.129 : -0.175) + advantage + trained, -0.715, 0.84);
    this.grip = lock(f, target, edge, counter);
    if (counter) f.stats.counters++;
    this.emit('clinch', f, edge);
    for (const p of [f, target]) {
      p.open = 0;
      p.slip = 0;
      p.parry = 0;
    }
    if (target.drawn >= 0 && (counter || (f === this.rival && this.final))) {
      this.lose(target, 'strip', f);
    } else if (this.final && f === this.rival && target.blades.length) {
      this.grip.beltSlot = target.blades[0];
    }
    if (f.drawn >= 0) this.lose(f, 'strip', target);
  }

  private contact(f: Fighter) {
    const m = f.move;
    if (!attacks.has(m) || f.hit) return;
    const g = this.other(f);
    const t = f.age - f.wind;
    if (m === 'throw') {
      if (t > 0.062) {
        f.hit = true;
        if (f.drawn >= 0) this.lose(f, 'throw', f);
      }
      return;
    }
    if (t > f.active + 0.038) {
      f.hit = true;
      const recovery = m === 'rush' ? 0.742 : m === 'hook' ? 0.512 : m === 'reach' ? 0.449 : 0.267;
      f.open = max(
        f.open,
        this.simple && f === this.rival ? this.simple.tuning.opening : recovery * (1 + 0.25 * f.fatigue)
      );
      f.balance = max(0.07, f.balance - (m === 'rush' ? 0.462 : 0.195));
      f.stats.misses++;
      this.emit('miss', f);
      if (f.evaded) {
        g.slip = f.open + 0.176;
        g.stats.slips++;
        this.emit('slip', g);
      }
      return;
    }
    if (t < -0.009) return;
    const grabbing = m === 'reach';
    const armed = f.drawn >= 0 && !grabbing;
    const heavy = m === 'rush' || m === 'hook';
    const h = turn(f.side);
    const reach = grabbing ? [0, 1] : [h];
    const targets = ['head', 'sternum', 'chest'] as const;
    let zone = '';
    const test = (a: Vector3, b: Vector3, radius: number) => {
      if (grabbing || g.guard > 0.08 || g.drawn >= 0) {
        for (const i of [0, 1]) {
          if (sweep(a, b, g.previous.hands[i].fist, g.points.hands[i].fist, radius + 0.066 * g.scale) >= 0)
            return i === 1 ? 'right' : 'left';
        }
      }
      for (const key of targets) {
        const size = key === 'head' ? 0.111 : 0.153;
        if (sweep(a, b, g.previous[key], g.points[key], radius + size * g.scale) >= 0) return key;
      }
      for (const i of [0, 1]) {
        if (sweep(a, b, g.previous.shoulders[i], g.points.shoulders[i], radius + 0.082 * g.scale) >= 0)
          return 'shoulder';
      }
      return '';
    };
    for (const i of reach) {
      const a = f.previous.hands[i].fist,
        b = f.points.hands[i].fist;
      if (armed) {
        const { axis } = heldBlade(f);
        for (let j = 8; j > 0 && !zone; j--) {
          const r = (bladeLength * j) / 8;
          zone = test(
            a.clone().addScaledVector(this.axes.get(f) ?? axis, r),
            b.clone().addScaledVector(axis, r),
            0.022
          );
        }
      }
      if (!zone) zone = test(a, b, 0.065 * f.scale);
      if (zone) break;
    }
    if (!zone) return;
    f.hit = true;
    const hand = zone === 'right' || zone === 'left';
    const facing = abs(delta(heading(g.pos, f.pos) - g.yaw)) < 1.33;
    const covered = g.guard > 0.387 && facing;
    const assisted = g === this.you ? this.simple : undefined;
    const parryTime = (assisted ? f.wind + 0.18 : 0.262) + (g === this.you && this.rules.drill ? 0.099 : 0);
    const parry =
      covered &&
      assisted?.lesson !== 'escape' &&
      (assisted?.lesson === 'guard' ||
        assisted?.lesson === 'disarm' ||
        (g.freshGuard && g.guardAge > 0 && g.guardAge < parryTime));
    // A blocked fist cannot finish its original arc through the guard.
    // Anchor the follow-through to the point that actually made contact.
    f.hitTime = f.age;
    f.contactPoint.copy(f.points.hands[h].fist);
    f.deflection = parry ? 1 : covered || hand ? 0.42 : 0;
    if (grabbing) {
      if (covered && parry && f.parry <= 0 && g.open <= 0) {
        f.open = assisted?.tuning.opening ?? 0.49;
        f.balance *= 0.65;
        g.parry = 0.539;
        g.stats.parries++;
        this.emit('parry', g);
      } else this.grab(f, g);
      return;
    }
    if (covered || (hand && g.guard > 0.082)) {
      g.stats.guarded++;
      g.balance = max(0, g.balance - (parry ? 0.011 : heavy ? 0.364 : 0.144));
      if (parry || (this.final && g === this.rival && this.repeats > 1)) {
        g.parry = 0.61;
        g.stats.parries++;
        f.open = assisted?.tuning.opening ?? 0.632;
        f.balance *= 0.58;
        if (armed) this.lose(f, 'strip', g);
        this.emit('parry', g);
      } else {
        this.emit('block', g);
        if (assisted) f.open = assisted.tuning.opening;
        g.vel.addScaledVector(front(f.yaw), 0.952);
        g.fatigue = clamp(g.fatigue + 0.05);
        if (g.balance < 0.09 && heavy) this.hurt(g, f, 0.723, false);
      }
      return;
    }
    if (zone === 'right' && g.drawn >= 0) {
      this.lose(g, 'strip', f);
      g.open = 0.51;
      g.balance *= 0.67;
      return;
    }
    f.stats.contacts++;
    const power = (heavy ? 1.035 : m === 'jab' ? 0.419 : 0.608) * (0.757 + 0.243 * f.balance) * (1 - 0.341 * f.fatigue);
    if (armed && !this.final && ((!hand && g.open > 0) || g.balance < 0.371)) {
      this.emit('warn', f);
      this.finish(f, 'stoppage');
      return;
    }
    this.hurt(g, f, armed ? 0.771 : power, zone === 'head');
  }
  private axes = new Map<Fighter, Vector3>();
  private afterBell = 0;

  // Let bodies and steel come to rest. No further hit can count after the call.
  settle() {
    this.events.length = 0;
    if (!this.afterBell) {
      for (const a of this.loose) a.live = false;
      if (!this.grip)
        for (const f of [this.you, this.rival]) {
          fadeFrom(f, 0.365);
          f.move = 'ready';
          f.guard = 0;
          f.vel.set(0, 0, 0);
          f.age = 0;
        }
    }
    this.afterBell += step;
    this.projectiles();
    if (this.grip) {
      if (
        this.grip.phase === 'pin' &&
        (this.result?.cause === 'submission' || (this.result?.cause === 'yield' && this.grip.under === this.you))
      )
        tapOnMat(this.grip, this.afterBell);
      return;
    }
    for (const f of [this.you, this.rival]) {
      f.time += step;
      f.age += step;
      f.blendTime = max(0, f.blendTime - step);
      stepFeet(f, step);
      const out = standing(f);
      if (this.result?.cause === 'yield' && f === this.you) {
        const hand = out.hands[0],
          open = ease(0.016, 0.442, this.afterBell);
        hand.point.lerp(
          f.pos
            .clone()
            .addScaledVector(right(f.yaw), -0.38 * f.scale)
            .addScaledVector(front(f.yaw), 0.197)
            .setY(1.709 * f.scale),
          open
        );
        hand.curl *= 1 - open;
      }
      pose(f, out);
    }
  }

  private projectiles() {
    for (const a of this.loose) {
      if (a.landed) continue;
      const old = a.p.clone();
      if (a.settling) {
        // Pivot about the first point that touched the floor, then skid.
        const tip = a.axis.y < 0;
        if (tip) a.p.addScaledVector(a.axis, bladeLength);
        const tilt = Math.asin(clamp(a.axis.y, -1, 1));
        const theta = Math.sign(tilt) * max(0, abs(tilt) - 14.4 * step);
        a.axis.setY(0);
        if (a.axis.lengthSq() < 1e-9) a.axis.set(1, 0, 0);
        a.axis.normalize().multiplyScalar(Math.cos(theta)).setY(Math.sin(theta));
        if (tip) a.p.addScaledVector(a.axis, -bladeLength);
        a.p.addScaledVector(a.velocity, step);
        a.velocity.multiplyScalar(0.812);
        a.p.y = ground(a.p) + 0.023 - min(0, bladeLength * a.axis.y);
        a.landed = theta === 0 && a.velocity.lengthSq() < 0.0064;
        continue;
      }
      a.age += step;
      a.p.addScaledVector(a.velocity, step);
      a.velocity.y -= 9.81 * step;
      if (a.live) {
        const target = this.other(a.by);
        const delta = a.axis.clone().multiplyScalar(bladeLength);
        const impact = ['head', 'sternum', 'chest'].some(key => {
          const k = key as 'head' | 'sternum' | 'chest';
          return (
            sweep(
              old.clone().add(delta),
              a.p.clone().add(delta),
              target.previous[k],
              target.points[k],
              (k === 'head' ? 0.129 : 0.17) * target.scale
            ) >= 0
          );
        });
        if (impact) {
          a.live = false;
          if (
            target.guard > 0.387 ||
            (this.final && target === this.rival && target.move === 'ready' && target.balance > 0.45)
          ) {
            this.emit('catch', target);
            target.guard = 0.89;
            target.parry = this.simple && target === this.you ? this.simple.tuning.opening : 0.391;
            target.stats.guarded++;
          } else if (!this.grip) {
            this.hurt(target, a.by, 0.803, false);
          }
          a.velocity.copy(right(target.yaw)).multiplyScalar(2.33);
          a.velocity.y = 0.8;
        }
      } else {
        const spin = v(a.velocity.z, 0, -a.velocity.x).normalize();
        a.axis.applyAxisAngle(spin, step * 15.2);
      }
      // A miss can carry past the seam. Let gravity bring the dagger
      // down instead of snapping it to the mat at the boundary.
      const surface = ground(a.p) + 0.023 - min(0, bladeLength * a.axis.y);
      if (a.p.y <= surface) {
        a.settling = true;
        a.live = false;
        a.p.y = surface;
        a.velocity.setY(0).multiplyScalar(0.269);
        this.emit('clatter', a.by, 0.54);
      }
    }
  }

  private struggle(p: Input, r: Input) {
    const h = this.grip!;
    const { top, under } = h;
    const attacker = top === this.you ? p : r;
    const defender = top === this.you ? r : p;
    const coach = this.final && top === this.rival;
    h.age += step;
    for (const f of [top, under]) f.time += step;
    const cpu = top === this.rival;
    const level = this.rules.difficulty - 1;
    const novice = (this.rules.drill ? 0.26 : 0) - level * 0.216;
    const strain = clamp((under.fatigue - top.fatigue) * 0.238, -0.19, 0.19);
    // A turn has to change the line of pressure. Continuing an old strafe
    // straight through the grab offers the other fighter the same hip.
    if (abs(defender.x) < 0.33 || defender.x * h.entrySide <= 0) h.freeTurn = true;
    if (!defender.guard) h.wasLoose = true;
    const braced = defender.guard && (h.freeTurn || h.wasLoose);
    if (h.phase === 'tie') {
      const effort = attacker.hold ? 1 : 0;
      const base = abs(attacker.x) + max(0, -attacker.y) * 0.66;
      h.tilt = mix(h.tilt, attacker.x, step * 8);
      const out = abs(defender.x) * (braced ? 0.694 : 0.237) + (defender.evade ? 0.19 : 0) + (braced ? 0.23 : 0);
      h.space += step * max(0, out - 0.31) * 1.24;
      const intent = effort * (0.598 + base * 0.687 + strain) + max(0, h.edge) * 0.148;
      const resistance = 0.498 + out * 0.398 + (cpu ? novice : -novice) * 0.46;
      h.edge += step * (intent - resistance);
      if (h.age > 0.208) {
        if (
          (h.edge >= 0.82 && (h.beltSlot < 0 || h.age > releaseTime + 0.065)) ||
          (h.age > 1.16 && h.edge > 0.19 && effort)
        ) {
          if (this.final && !cpu && h.counter) {
            this.emit('learned', top);
            this.finish(top, 'balance');
            return;
          }
          phase(h, 'cast');
        } else if (h.space > 0.417 || h.edge < -0.546 || h.age > 1.68) {
          if (h.space > 0.417) {
            under.stats.escapes++;
            h.escaped = true;
            this.emit('escape', under);
            phase(h, 'rise');
          } else {
            reverse(h);
            this.emit('reversal', h.top);
          }
        }
      }
    } else if (h.phase === 'cast' && h.age >= 0.662) {
      top.stats.takedowns++;
      this.reaction = 1;
      this.emit('fall', top);
      phase(h, 'pin');
      const outside = (this.rules.seed + 17 * under.id + 7 * top.stats.takedowns) & 1 ? 1 : -1;
      h.weak = h.counter || this.rules.drill || cpu ? top.dodge : outside;
      h.space = 0;
      if (this.final && top === this.you) this.finish(top, 'balance');
    } else if (h.phase === 'down' && h.age >= 0.662) {
      this.emit('fall', top);
      this.finish(top, 'knockout');
    } else if (h.phase === 'pin') {
      const change = h.age > 1.69 && h.age < 3.37;
      const direction = (change ? -1 : 1) * h.weak;
      const lift = max(0, 0.35 + 0.65 * sin((h.age - 0.24) * 3.74));
      const brace = clamp(attacker.x * direction, -1, 1);
      h.tilt = mix(h.tilt, attacker.x, step * 6.2);
      h.lift = mix(h.lift, lift, step * 9);
      h.roll = mix(h.roll, h.lift * direction, step * 8);
      const escaping = max(0, defender.x * direction);
      const resistance = !cpu && defender.guard ? 0.167 : !cpu ? 0.259 * abs(defender.x) : 0;
      let pressure = attacker.hold ? 0.163 + 0.576 * brace + 0.128 * max(0, attacker.y) + strain - resistance : -0.66;
      // Give the player time to see the escape cue, then tighten the hold.
      const assisted = cpu ? this.simple : undefined;
      if (assisted && pressure > 0 && h.age < 1.4) pressure *= assisted.tuning.pinPressure;
      const push =
        assisted && !braced && !h.bridged
          ? 0
          : (0.28 + (braced ? 0.968 : !cpu ? 0.447 : h.bridged ? 0.558 : 0.085) * escaping) * h.lift;
      const modifier = (cpu ? -1 : 1) * novice * 0.35;
      h.pressure = clamp(h.pressure + step * (pressure + modifier - 0.234 * push));
      h.space = clamp(h.space + step * (push - pressure * 0.434 - (attacker.hold ? 0 : -0.27) + modifier * -0.44));
      if (defender.evade && escaping > 0.42 && h.age > 0.18 && !h.bridged) {
        h.space += 0.352;
        h.bridged = true;
      }
      if (h.pressure >= 1 && h.age > 1.022 && !coach) {
        under.stats.taps++;
        this.finish(top, 'submission');
      } else if (h.space >= (cpu ? escapeSpace : 0.793) || (coach && h.age > 2.89) || h.age > 5.87) {
        h.escaped = h.space >= (cpu ? escapeSpace : 0.793);
        if (h.escaped) {
          under.stats.escapes++;
          this.emit('escape', under);
        } else this.emit('release', top);
        phase(h, 'rise');
      }
    } else if (h.phase === 'rise' && h.age > riseTime(h)) {
      if (coach && h.escaped) this.finish(this.you, 'escape');
      this.grip = null;
      for (const f of [top, under]) {
        f.balance = 0.831;
        f.fatigue = clamp(f.fatigue + 0.033);
        f.open = 0;
        f.age = 0;
        f.blendTime = 0;
      }
      return;
    }
    onMat(h);
    if (h.phase === 'tie' && h.beltSlot >= 0 && h.age >= releaseTime && h.age - step < releaseTime) {
      this.lose(under, 'strip', top);
    }
  }

  tick(p: Input, r: Input = neutral()) {
    this.events.length = 0;
    if (this.result) return;
    this.time += step;
    wear(this.you);
    wear(this.rival);
    this.tapTime = p.tap ? this.tapTime + step : 0;
    this.reaction = max(0, this.reaction - step * 0.982);
    if (this.tapTime > 0.575) {
      this.you.stats.taps++;
      this.finish(this.rival, 'yield');
      return;
    }
    this.projectiles();
    if (this.simple) p = this.simple.controls(this, p);
    if (this.grip) {
      this.struggle(p, r);
      return;
    }
    const pair = [this.you, this.rival];
    for (const f of pair) {
      if (f.drawn >= 0) this.axes.set(f, heldBlade(f).axis);
      const input = f === this.you ? p : r;
      this.prepare(f, input);
      this.advance(f, input);
    }
    const apart = this.you.pos.clone().sub(this.rival.pos);
    const d = apart.length();
    // Both shoulders come forward through a hook. Make space during the wind-up.
    const lean = max(
      this.you.move === 'hook' ? ease(0, 0.32, this.you.age) : 0,
      this.rival.move === 'hook' ? ease(0, 0.32, this.rival.age) : 0
    );
    const clearance = (0.263 + lean * 0.097) * (this.you.scale + this.rival.scale);
    if (d < clearance) {
      apart.normalize().multiplyScalar((clearance - d) * 0.5);
      this.you.pos.add(apart).clampLength(0, 3.45);
      this.rival.pos.sub(apart).clampLength(0, 3.45);
    }
    for (const f of pair) {
      if (stepFeet(f, step)) this.emit('step', f, f.move === 'rush' && f.age < f.wind ? 0.97 : 0.38);
      pose(f, standing(f));
    }
    for (const f of pair) {
      if (this.grip || this.result) break;
      this.contact(f);
    }
  }
}
