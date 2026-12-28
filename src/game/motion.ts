import { sockets } from './weapons';
import { postures } from '../rider/posture';
import { cadets, type Fighter } from './fighters';
import {
  blend,
  clamp,
  delta,
  ease,
  fist,
  front,
  ground,
  mix,
  q,
  right,
  sides,
  spatial,
  v,
  wave,
  type Form
} from './frame';

const { abs, sin, cos, PI, min, max } = Math;

// Store each planted ankle in world space. Only the swinging leg steers into the
// next footprint. A hard change of direction shortens that step before switching.
export function stepFeet(f: Fighter, dt: number, place = false) {
  const speed = f.vel.length() / f.scale;
  const fighting = f.mode === 'spar';
  const running = clamp((speed - 1.4) * 0.54);
  const plant = f.move === 'rush' ? wave(f.wind * 0.135, f.wind * 0.285, f.wind * 0.914, f.wind + 0.075, f.age) : 0;
  const targets = sides.map(side => {
    const width = fighting ? 0.199 + f.guard * 0.033 : 0.12;
    const lead = fighting ? -0.216 * side * (1 - 0.48 * running) : -0.047 * side;
    const p = f.pos
      .clone()
      .addScaledVector(right(f.yaw), width * side * f.scale)
      .addScaledVector(front(f.yaw), (lead + (side < 0 ? 0.153 * plant : 0)) * f.scale);
    p.y = ground(p) + 0.086 * f.scale;
    return { p, yaw: f.yaw - (side > 0 && fighting ? 0.56 : 0.105 * side) };
  });
  if (place) {
    for (const [i, target] of targets.entries()) {
      const foot = f.gait[i];
      foot.foot.copy(target.p);
      foot.progress = 1;
      foot.yaw = target.yaw;
      foot.lift = 0;
    }
    return false;
  }
  f.lastStep += dt;
  const error = f.gait.map(
    ({ foot, yaw }, i) => foot.distanceTo(targets[i].p) + 0.175 * abs(delta(yaw - targets[i].yaw))
  );
  if (f.gait.every(a => a.progress === 1)) {
    const far = error[0] > error[1] ? 0 : 1;
    let i = f.foot;
    if (error[far] > error[i] + 0.115 || error[i] < 0.047) i = far;
    if (error[i] < (speed > 0.2 ? 0.058 : 0.107) || f.lastStep < 0.035) return false;
    const a = f.gait[i];
    a.start.copy(a.foot);
    a.fromYaw = a.yaw;
    f.gaitClock = plant && i === 0 && speed < 0.51 ? f.wind * 0.333 : clamp(0.286 / (1 + 0.36 * speed), 0.108, 0.28);
    a.goal.copy(targets[i].p).addScaledVector(f.vel, f.gaitClock * 1.32);
    a.progress = 0;
    f.foot = i;
  }
  const a = f.gait[f.foot],
    target = targets[f.foot];
  const trailing = error[1 - f.foot];
  a.progress = min(1, a.progress + (dt * (1 + max(0, trailing - 0.22) * 6)) / f.gaitClock);
  const u = a.progress;
  if (u < 0.89) {
    const next = target.p.clone().addScaledVector(f.vel, f.gaitClock * (1.27 - u));
    a.goal.lerp(next, 1 - Math.exp(-24 * dt));
    if (u > 0.33 && a.goal.distanceTo(target.p) > 0.34) a.goal.lerp(target.p, 0.45);
  }
  a.goal.y = ground(a.goal) + 0.086 * f.scale;
  const contact = ease(0, 1, u);
  a.lift = sin(PI * u) * clamp(a.start.distanceTo(a.goal) * 0.215, 0.034, 0.125);
  a.foot.lerpVectors(a.start, a.goal, contact).y += a.lift;
  a.yaw = a.fromYaw + delta(target.yaw - a.fromYaw) * contact;
  f.cycle = (f.foot + u) * PI;
  if (u < 1) return false;
  f.foot = 1 - f.foot;
  f.lastStep = 0;
  return true;
}

export function fadeFrom(f: Fighter, duration: number) {
  f.transition = f.form;
  f.blendTime = duration;
  f.blendSpan = duration;
}

export function standing(f: Fighter): Form {
  const { scale, sinceAction, time, guard: g, side: s, age: t, wind: w, active: reach } = f;
  const { pt, rot, dir } = spatial(f.pos, f.yaw, scale);
  const portrait = f.mode === 'view' ? postures[cadets[f.id].base] : null;
  const calm = f.mode !== 'spar';
  const stride = clamp(f.vel.length() / 1.52);
  const footfall = calm ? f.stride : sin(f.cycle);
  const inh = sin(time * (2.66 + 1.23 * f.fatigue) + f.id * 1.23);
  const breathe = inh * (0.005 + 0.008 * f.fatigue);
  const impact = f.hitTime > 0 && f.hit;
  const age = impact ? t - f.hitTime : 0;
  const recover = ease(0.012, 0.226, age);
  const travel = impact ? f.hitTime : t;
  const windup = wave(0, w * 0.63, w * 0.91, w + reach * 0.64, travel) * (1 - recover);
  const extend = wave(w * 0.9, w + reach * 0.73, w + reach, w + reach + 0.29, travel) * (1 - recover);
  const rush = f.move === 'rush';
  const straight = f.move === 'jab' || f.move === 'cross' || rush;
  const hook = f.move === 'hook';
  const grapple = f.move === 'reach' || f.move === 'check';
  const heave = straight || hook || grapple || f.move === 'throw';
  const feint = f.move === 'feint' ? wave(0, 0.14, 0.17, 0.35, t) : 0;
  const pull = heave ? windup : feint;
  const strike = heave ? extend : feint * 0.34;
  const slip = f.move === 'evade' ? wave(0, 0.108, 0.234, 0.42, t) : 0;
  const recoil = f.move === 'stagger' ? wave(0, 0.083, 0.169, f.duration, t) : 0;
  const weight = slip * f.dodge;
  const quiet = f.mode === 'sneak' ? g : 0;
  const low =
    0.14 * quiet + (rush ? 0.134 : hook ? 0.068 : 0.026) * pull + slip * 0.125 + 0.035 * g + 0.052 * (1 - f.balance);
  const lunge = (rush ? 0.139 : 0.067) * strike;
  const torso = (calm ? 0.026 : 0.135) + low * 0.91 + (rush ? 0.37 : 0.21) * strike + 0.084 * stride - recoil * 0.28;
  const twist = calm
    ? (portrait?.turn ?? -0.118) + 0.077 * footfall * stride
    : -0.31 * (1 - g * 0.64) - s * 0.29 * pull + s * (hook ? 0.98 : 0.58) * strike + recoil * f.staggerSide * 0.36;
  const lean = -0.2 * weight - 0.145 * pull * s - 0.17 * recoil * f.staggerSide - 0.047 * footfall * stride;
  const base =
    (calm ? 0.928 : 0.854) +
    breathe -
    low -
    0.038 * recoil -
    0.036 * stride -
    (calm ? 0.016 : 0.025) * stride * cos(f.cycle * 2);
  const hip = pt(0.034 * footfall * stride + 0.041 * weight, base, 0.023 + 0.03 * pull - lunge + 0.044 * recoil);
  hip.y += ground(f.pos);
  const pelvis = rot(-torso * 0.35, twist * 0.52, lean * 0.4);
  // Shorten the stance rather than floating a planted sole at maximum reach.
  for (const [i, a] of f.gait.entries()) {
    const offset = v(0.095 * sides[i], 0, 0)
      .multiplyScalar(scale)
      .applyQuaternion(pelvis);
    const gap = a.foot.clone().sub(hip).sub(offset);
    const height = Math.sqrt(max(0.357 * scale * scale, (0.849 * scale) ** 2 - gap.x ** 2 - gap.z ** 2));
    hip.y = min(hip.y, a.foot.y + height - offset.y);
  }
  const dy = (hip.y - f.pos.y) / scale - base;
  const feet = f.gait.map(({ foot, lift, yaw, progress }, i) => ({
    point: foot.clone(),
    pole: dir(sides[i] * (calm ? 0.17 : 0.44), -0.11, -1),
    rotation: q(lift * 2.12 * cos(progress * PI), yaw, 0),
    curl: -lift * 0.91
  }));
  const hands = sides.map(side => {
    const lead = side < 0;
    const armed = side === 1 && f.drawn >= 0;
    const rest = side === 1 ? portrait?.right : portrait?.left;
    let x = side * (0.161 - 0.043 * g);
    let y = (lead ? 1.337 : 1.37) + breathe + g * 0.117 - low * 0.9;
    let z = (lead ? -0.419 : -0.248) + g * (lead ? 0.118 : -0.029);
    let pole = dir(side * 0.47, -1, 0.23);
    let fingers = dir(-side * 0.24, 0.85, -0.46);
    let palm = dir(-side, 0.02, 0.39);
    let curl = armed ? 0.986 : 1.21;
    if (calm) {
      x = side * (f.broad ? 0.287 : 0.266);
      y = 0.796 + (0.041 + 0.089 * max(0, -side * footfall)) * stride;
      z = -0.061 + side * stride * footfall * 0.24 + 0.022 * cos(time + side);
      fingers = dir(-side * 0.1, -1, -0.075);
      palm = dir(-side, 0.12, 0.17);
      pole = dir(side * 0.37, -0.2, 1);
      curl = portrait?.curl ?? 0.245;
      if (f.mode === 'walk' && g) {
        x = mix(x, side * 0.157, g);
        y = mix(y, 1.427, g);
        z = mix(z, -0.299, g);
        fingers.lerp(dir(-side * 0.24, 0.85, -0.46), g);
        palm.lerp(dir(-side, 0.02, 0.39), g);
        pole.lerp(dir(side * 0.47, -1, 0.23), g);
        curl = mix(curl, 1.19, g);
      }
      if (quiet) {
        y += quiet * (side > 0 ? -0.018 : 0.087);
        z -= quiet * 0.146;
        curl += quiet * 0.135;
      }
      if (rest) {
        [x, y, z] = rest.wrist;
        fingers = dir(...rest.fingers);
        palm = dir(...rest.palm);
        pole = dir(...rest.elbow);
        curl = rest.curl;
      }
    } else {
      z += 0.041 * sin(f.cycle + side) * stride + recoil * 0.087;
      x += weight * 0.092 + recoil * side * 0.21;
      y -= slip * 0.03 + 0.195 * recoil + 0.13 * f.fatigue * (1 - g);
      if (side === s || grapple) {
        x += side * (pull * (rush ? 0.183 : 0.069) + 0.095 * feint);
        z += pull * (rush ? 0.26 : 0.135);
        y -= pull * (rush ? 0.161 : 0.073);
        if (f.move === 'throw') {
          y += windup * 0.405;
          z += windup * 0.21;
        }
        if (hook) x += side * 0.345 * wave(w * 0.48, w, w + 0.061, w + reach * 0.91, t);
        const armTarget = grapple ? 0.197 : hook ? -0.123 : rush ? 0.07 : 0.025;
        x = mix(x, side * armTarget, strike);
        y = mix(y, grapple || rush || armed ? 1.22 + f.focus * 0.4 : 1.484 + f.focus, strike);
        z = mix(z, grapple ? -0.824 : rush ? -0.94 : hook ? -0.795 : -0.879, strike);
        fingers.lerp(dir(-side * (hook ? 0.86 : 0.042), 0.018, -1), strike);
        palm.lerp(dir(-side * 0.41, -0.94, 0), strike);
        pole.lerp(dir(side * (hook ? 2 : 0.75), hook ? 0.22 : -1, 0.48), strike);
        if (grapple) curl = mix(curl, 0.26, strike);
      }
      if (armed) {
        x += 0.066;
        z -= 0.063;
        y -= 0.16 * (1 - strike);
        fingers = dir(-0.4, 0.28, -0.904);
        palm = dir(-0.956, -0.1, 0.31);
      }
      if (side > 0 && f.move === 'draw' && f.blades.length) {
        const h = wave(0, 0.17, 0.224, f.duration, t);
        fingers.lerp(dir(0.04, -0.55, -0.77), h);
        pole.lerp(dir(0.88, 0.045, 1), h);
        curl = mix(curl, 0.42, wave(0, 0.107, 0.128, 0.169, t));
      }
    }
    const rotation = fist(side, fingers, palm);
    const point = pt(x, y + dy, z);
    if (side > 0 && f.move === 'draw' && f.blades.length) {
      const slot = sockets[f.blades[0]];
      const hand = slot.point
        .clone()
        .multiplyScalar(scale)
        .addScaledVector(slot.axis, -0.265 * ease(0.18, 0.292, t))
        .applyQuaternion(pelvis)
        .add(hip);
      point.lerp(hand, wave(0, 0.164, 0.283, f.duration, t));
    }
    if (impact && heave && side === s && recover < 1) {
      // The elbow folds as the body follows the hand. A late parry also
      // pushes the wrist off the line that led to the contact.
      const bounce = ease(0, 0.114, age);
      const push = 0.018 * wave(0, 0.029, 0.031, 0.077, age) - 0.066 * bounce;
      const held = f.contactPoint
        .clone()
        .addScaledVector(front(f.aim), push)
        .addScaledVector(right(f.aim), side * f.deflection * 0.221 * bounce);
      held.y += f.deflection * 0.062 * bounce;
      point.lerp(held, 1 - recover);
    }
    if (rest) point.add(fingers.normalize().multiplyScalar(0.081 * scale));
    return { point, rotation, pole, curl };
  });
  const live: Form = {
    hip,
    pelvis,
    spine: rot(-torso * 0.71, twist * 0.78, lean * 0.78),
    chest: rot(-torso, twist, lean),
    neck: rot(-torso * 0.68, twist * 0.46, lean * 0.6),
    head: rot(
      calm ? -0.048 + 0.032 * cos(time) : -torso * 0.28 - 0.066 + f.focus * 0.7 + recoil * 0.26,
      (portrait?.turn ?? 0) * 0.16 + 0.026 * sin(time * 1.67) + recoil * 0.35 * f.staggerSide,
      lean * 0.26
    ),
    hands,
    feet,
    breath: f.fatigue * 0.8 + stride * 0.17 + 0.04,
    strain: clamp(recoil * 0.93 + 0.22 * strike + 0.085 * g)
  };
  return f.transition && f.blendTime > 0 ? blend(f.transition, live, ease(0, 1, 1 - f.blendTime / f.blendSpan)) : live;
}
