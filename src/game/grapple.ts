import type { Vector3 } from 'three';

import { type Fighter, pose } from './fighters';
import { blend, clamp, ease, fist, front, heading, mix, q, sides, spatial, v, wave, type Form } from './frame';
import { standing, stepFeet } from './motion';
import { beltHilt, sockets } from './weapons';

export type Grip = {
  phase: 'tie' | 'cast' | 'pin' | 'rise' | 'down';
  top: Fighter;
  under: Fighter;
  start: Form[];
  origin: Vector3;
  yaw: number;
  age: number;
  tilt: number;
  lift: number;
  edge: number;
  pressure: number;
  space: number;
  roll: number;
  weak: number;
  fromFloor: boolean;
  counter: boolean;
  beltSlot: number;
  escaped: boolean;
  bridged: boolean;
  entrySide: number;
  freeTurn: boolean;
  wasLoose: boolean;
};

export function lock(top: Fighter, under: Fighter, edge: number, counter: boolean): Grip {
  const origin = top.pos.clone().lerp(under.pos, 0.5).clampLength(0, 3.1);
  const yaw = heading(top.pos, under.pos);
  const entrySide = Math.abs(under.steering) > 0.33 ? Math.sign(under.steering) : 0;
  const wasLoose = under.guardAge === 0;
  for (const f of [top, under]) {
    f.vel.set(0, 0, 0);
    f.reachBuffer = 0;
    f.move = 'ready';
    f.guard = 0;
    f.blendTime = 0;
    f.guardAge = 0;
  }
  return {
    top,
    under,
    origin,
    yaw,
    edge,
    counter,
    phase: 'tie',
    start: [top.form, under.form],
    age: 0,
    tilt: 0,
    lift: 0,
    pressure: 0,
    space: 0,
    roll: 0,
    weak: 1,
    fromFloor: false,
    beltSlot: -1,
    bridged: false,
    entrySide,
    freeTurn: entrySide === 0,
    wasLoose,
    escaped: false
  };
}

export function phase(h: Grip, next: Grip['phase']) {
  h.start = [h.top.form, h.under.form];
  if (next === 'rise') h.fromFloor = h.phase === 'pin';
  if (next === 'down') {
    h.origin.copy(h.under.pos).addScaledVector(front(h.yaw), 0.516);
    h.origin.addScaledVector(front(h.yaw), Math.max(0, 1.392 - h.origin.distanceTo(h.top.pos)));
  }
  h.top.beltPull = h.under.beltPull = 0;
  h.phase = next;
  h.age = 0;
  if (next === 'rise') {
    for (const [i, f] of [h.top, h.under].entries()) {
      const side = i ? -1 : 1;
      const dx = h.fromFloor ? 0.565 : 0.19;
      f.yaw = h.yaw + Math.atan2(dx, 0.72) + i * Math.PI;
      f.pos.copy(spatial(h.origin, h.yaw).pt(side * dx, 0, side * 0.72)).clampLength(0, 3.43);
      f.move = 'ready';
      f.age = 0;
      f.guard = 0;
      stepFeet(f, 0, true);
    }
  }
}

export function reverse(h: Grip) {
  [h.top, h.under] = [h.under, h.top];
  h.yaw += Math.PI;
  h.top.stats.reversals++;
  h.edge = 0.65;
  h.freeTurn = true;
  phase(h, 'cast');
}

// Same pivot as landmarks, before solving the arm reach.
function torso(p: Form, scale: number) {
  return p.hip
    .clone()
    .add(v(0, 0.104, 0).applyQuaternion(p.pelvis).multiplyScalar(scale))
    .add(v(0, 0.173, 0.006).applyQuaternion(p.spine).multiplyScalar(scale));
}

function tie(h: Grip, attacker: boolean): Form {
  const f = attacker ? h.top : h.under;
  const { pt, dir, rot } = spatial(h.origin, h.yaw + (attacker ? 0 : Math.PI));
  const { scale: k } = f;
  const pull = attacker ? h.tilt : -h.tilt;
  const push = attacker ? h.edge : -h.edge;
  const rock = 0.022 * Math.sin(f.time * 9.86);
  const height = k * (0.765 - 0.055 * push + rock);
  const offset = (attacker ? -0.12 : -0.09) + pull * 0.095;
  const elbow = attacker ? -1 : 1;
  return {
    hip: pt(offset * 0.53 - 0.043, height, 0.358 + 0.046 * push),
    pelvis: rot(-0.157, 0.16 - pull * 0.19, -0.084 * pull),
    spine: rot(-0.29, -0.07, -0.17 * pull),
    chest: rot(-0.356 + 0.09 * push, 0.11 * elbow - 0.24 * pull, -0.21 * pull),
    neck: rot(-0.28, -0.11, -0.085 * pull),
    head: rot(-0.09, -0.31, 0.039),
    hands: sides.map(side => {
      const high = side === elbow;
      return {
        point: v(),
        pole: dir(side * 0.82, high ? -0.51 : -0.6, high ? 0.03 : 0.56),
        rotation: fist(side, dir(high ? 0.41 : 0.15, high ? 0.48 : 0.06, -1), dir(-side, -0.28, 0.15)),
        curl: 0.68
      };
    }),
    feet: sides.map(side => ({
      point: pt(side * 0.27, 0.086 * k, 0.37 + side * 0.174),
      pole: dir(0.295 * side, -0.17, -1),
      rotation: rot(0, -side * 0.36),
      curl: 0
    })),
    breath: 0.55,
    strain: 0.31
  };
}

// Reach for the other cadet's turning shoulder and sleeve. A fixed
// mat-space target misses short riders and crosses a taller one's neck.
function clinch(h: Grip) {
  const forms = [tie(h, true), tie(h, false)];
  for (const [i, other] of [h.under, h.top].entries()) {
    const body = forms[1 - i];
    const chest = torso(body, other.scale);
    for (const [j, hand] of forms[i].hands.entries()) {
      const high = j === i;
      hand.point
        .set(-sides[j] * (high ? 0.195 : 0.27), high ? 0.197 : 0.049, high ? -0.092 : -0.1)
        .multiplyScalar(other.scale)
        .applyQuaternion(body.chest)
        .add(chest);
    }
  }
  return forms;
}

// One arm controls the shoulder while the other closes over the hilt.
// Keep the blade in its own scabbard until the fingers are in position.
export const releaseTime = 0.45;
function takeBlade(h: Grip) {
  const { top, under, beltSlot: slot, age } = h;
  if (slot < 0 || age >= 0.745) return;
  const { dir, rot } = spatial(h.origin, h.yaw);
  const reach = wave(0.018, 0.247, releaseTime, 0.731, age);
  const pull = ease(0.256, releaseTime, age);
  const crouch = wave(0.015, 0.231, 0.295, 0.683, age);
  const garment = under.form;
  garment.pelvis.slerp(rot(-0.097, Math.PI + 0.628, 0.025), reach * 0.93);
  under.beltPull = under.blades[0] === slot ? pull * 0.267 : 0;
  const body = top.form;
  body.hip.addScaledVector(dir(-0.132, -0.099, -0.04), crouch);
  body.chest.slerp(rot(-0.643, -0.215, 0.235), crouch);
  body.spine.slerp(rot(-0.461, -0.117, 0.212), crouch);
  body.neck.slerp(rot(-0.466, -0.196, 0.254), crouch);
  body.head.slerp(rot(-0.528, -0.385, 0.045), crouch);
  garment.hands[1].point.addScaledVector(dir(-0.171, -0.028, 0.024), crouch);
  const hand = body.hands[0];
  const follow = ease(releaseTime, 0.61, age);
  const hilt = beltHilt(under, slot);
  if (under.blades[0] !== slot)
    hilt.addScaledVector(sockets[slot].axis.clone().applyQuaternion(garment.pelvis), -0.267);
  hilt.addScaledVector(dir(-0.278, 0.142, 0.104), follow);
  hand.point.lerp(hilt, reach);
  hand.rotation.slerp(fist(-1, dir(0.34, -0.55, -0.83), dir(0.87, -0.16, 0.3)), reach);
  hand.pole.lerp(dir(-1, -0.342, 0.48), reach);
  hand.curl = mix(hand.curl, 0.134 + 0.871 * wave(0.194, 0.263, 0.421, 0.485, age), reach);
  pose(top, body);
  pose(under, garment);
}

// Pin in a shared mat frame. The top cadet kneels across the line of the
// ribs. The other turns a shoulder up, with both boots free to bridge.
function canvas(h: Grip, attacker: boolean, fall: number): Form {
  const r = spatial(h.origin, h.yaw);
  const { pt, dir, rot } = r;
  const k = h.under.scale;
  const side = h.roll,
    lean = h.tilt,
    force = h.lift;
  const arch = 0.053 * force + (h.phase === 'pin' ? 0.009 * Math.sin(h.age * 7) : 0);
  const twist = side * 0.428;
  const down = h.phase === 'down';
  const t = attacker ? h.top : h.under;
  const arc = Math.sin(fall * Math.PI);
  if (!attacker) {
    return {
      hip: pt(0.018 * side, (down ? 0.172 : 0.165) * k + arch + 0.048 * arc, 0.019 * k),
      pelvis: rot(Math.PI * 0.5 - 0.079 * force, Math.PI, twist * 0.2).multiply(q(0, twist * 0.43, 0)),
      spine: rot(down ? 1.73 : 1.62 + 0.08 * force, Math.PI, 0.19 * twist).multiply(q(0, twist * 0.84, 0)),
      chest: rot(down ? 1.744 : 1.619, Math.PI, 0.16 * twist).multiply(q(0, twist, 0)),
      neck: rot(down ? 1.764 : 1.514, Math.PI, 0.138 * twist - 0.06).multiply(q(0, twist * 0.61, 0)),
      head: rot(down ? 1.582 : 1.26, Math.PI + 0.12, 0.41 + 0.16 * side).multiply(q(0, twist * 0.64, 0)),
      hands: sides.map(s => {
        const pinned = s === 1;
        const point = down
          ? pt(-s * 0.609 * k, 0.055 * k, -0.326 * k)
          : pinned
            ? pt(-0.425 + 0.031 * side, 0.085 + 0.019 * force, -0.588 * k)
            : pt(0.081 + lean * 0.04, 0.457 + arch + 0.21 * (h.top.scale - 1), -0.298 * k + lean * 0.064);
        return {
          point,
          pole: down ? dir(-s * 0.19, -0.143, 0.95) : pinned ? dir(-0.94, -0.174, 0.66) : dir(0.86, -0.54, 0.24),
          rotation: down
            ? fist(s, dir(-s * 0.91, 0.042, -0.39), dir(0, 1, 0))
            : pinned
              ? fist(s, dir(0.073, 0.043, -0.99), dir(-0.44, -0.86, 0.02))
              : fist(s, dir(-0.83, 0.69, 0.146), dir(-0.51, -0.58, 0.44)),
          curl: down ? 0.1 : 0.42
        };
      }),
      feet: sides.map(s => ({
        point: pt(
          -s * 0.252 * k,
          0.087 * k + (down ? 0 : arc * (s > 0 ? 0.312 : 0.149)),
          k * (down ? 0.826 : 0.576 + s * 0.109)
        ),
        pole: dir(-s * 0.32, 1, 0.28),
        rotation: rot(down ? 1.315 : 0.025, Math.PI + s * 0.37),
        curl: 0
      })),
      breath: 0.88,
      strain: down ? 1 : 0.59
    };
  }
  const straddle = spatial(h.origin, h.yaw + Math.PI / 2);
  const press = h.pressure;
  const lift = 0.023 * force - 0.012 * press;
  const offset = 0.072 * lean;
  return {
    hip: pt(0.457 * t.scale, (t.broad ? 0.426 : 0.418) * t.scale + lift - 0.04 * arc, -0.284 * k + offset * 0.61),
    pelvis: straddle.rot(-0.772, 0.021, lean * 0.072),
    spine: straddle.rot(-1.11, -0.033, lean * 0.15),
    chest: straddle.rot(-1.23 + lift, -0.16, lean * 0.197),
    neck: straddle.rot(-1.07, 0.051, 0.028),
    head: straddle.rot(-0.921, -0.27, 0.039),
    hands: sides.map(s => ({
      point:
        s > 0
          ? pt(-0.399 + 0.031 * side, 0.151 + 0.019 * force, -0.491 * k)
          : pt(0.237 + 0.022 * side, 0.034, 0.008 * k + Math.min(0, lean) * 0.153),
      pole: dir(-0.08, 0.26, s > 0 ? -0.72 : 0.75),
      rotation:
        s > 0
          ? fist(s, dir(-0.72, -0.413, -0.09), dir(0.25, -0.77, 0.27))
          : fist(s, dir(-0.128, -0.887, -0.111), dir(0.56, -0.01, -0.82)),
      curl: s > 0 ? 0.72 : 1.04
    })),
    feet: sides.map(s => ({
      point: pt(0.861 * t.scale, (t.broad ? 0.198 : 0.188) * t.scale, -0.305 * k - s * 0.286),
      pole: dir(-1, -0.43, -s * 0.39),
      rotation: straddle.rot(-1.19, -s * 0.26),
      curl: 0.41
    })),
    breath: 0.75,
    strain: 0.291
  };
}

export const riseTime = (h: Grip) => (h.fromFloor ? 1.32 : 0.72);

// Keep the bent elbows on the rib cage as the lower cadet rolls. A straight
// world-space blend sends the wrist through the elbow halfway to the mat.
function rollArms(begin: Form, end: Form, out: Form, t: number, scale: number) {
  const start = torso(begin, scale),
    finish = torso(end, scale),
    centre = torso(out, scale);
  const a = out.chest.clone().multiply(begin.chest.clone().invert());
  const b = out.chest.clone().multiply(end.chest.clone().invert());
  for (const [j, hand] of out.hands.entries()) {
    const from = begin.hands[j],
      to = end.hands[j];
    hand.point
      .copy(from.point)
      .sub(start)
      .applyQuaternion(a)
      .lerp(to.point.clone().sub(finish).applyQuaternion(b), t)
      .add(centre);
    hand.pole.copy(from.pole).applyQuaternion(a).lerp(to.pole.clone().applyQuaternion(b), t);
    hand.rotation.copy(from.rotation).premultiply(a);
    const final = to.rotation.clone().premultiply(b);
    if (j === 1) {
      const mid = fist(1, v(0.16, 0.624, -0.718), v(0.44, -0.703, -0.486)).premultiply(out.chest);
      const arc = Math.sin(Math.PI * t);
      hand.point.addScaledVector(v(0.082, 0.025, -0.103).applyQuaternion(out.chest), arc);
      hand.pole.addScaledVector(v(-0.13, -0.284, 0.089).applyQuaternion(out.chest), arc);
      if (t < 0.5) hand.rotation.slerp(mid, t * 2);
      else hand.rotation.copy(mid).slerp(final, t * 2 - 1);
    } else hand.rotation.slerp(final, t);
  }
}

// Peel away to opposite sides. One knee folds under the hips while
// the other boot plants. Hold the plant until it carries the weight.
function rise(h: Grip, i: number, f: Fighter) {
  const begin = h.start[i],
    upright = standing(f);
  const t = clamp(h.age / riseTime(h));
  const u = ease(0, 1, t);
  if (u <= 0 || u >= 1) return u === 0 ? begin : upright;
  if (!h.fromFloor) {
    const moving = blend(begin, upright, u);
    for (const [j, leg] of moving.feet.entries()) {
      const phase = j ? ease(0.05, 0.53, t) : ease(0.42, 0.98, t);
      leg.point.copy(begin.feet[j].point).lerp(upright.feet[j].point, phase);
      leg.point.y += 0.054 * Math.sin(phase * Math.PI);
    }
    return moving;
  }

  const { pt, dir, rot } = spatial(f.pos, f.yaw, f.scale);
  const plant = i ? 1 : 0;
  const knee: Form = {
    ...upright,
    hip: pt(i ? -0.071 : 0.06, i ? 0.438 : 0.462, -0.173),
    pelvis: rot(-0.361, i ? 0.195 : -0.21),
    spine: rot(-0.684, i ? 0.12 : -0.21),
    chest: rot(-0.885, i ? -0.21 : 0.19),
    neck: rot(-0.52),
    head: rot(-0.314),
    hands: sides.map((s, j) => {
      const post = j !== plant;
      return {
        point: post ? pt(0.365 * s, 0.135, -0.57) : pt(0.216 * s, 0.731, -0.711),
        pole: dir(s * 0.75, -0.737, 0.55),
        rotation: post
          ? fist(s, dir(0, -0.52, -1), dir(-s * 0.35, -1, 0.2))
          : fist(s, dir(-s * 0.46, 0.72, -0.52), dir(-s * 0.611, -0.591, -0.176)),
        curl: post ? 0.13 : 0.54
      };
    }),
    feet: sides.map((s, j) =>
      j === plant
        ? upright.feet[j]
        : {
            point: pt((i ? 0.306 : 0.248) * s, 0.194, i ? 0.206 : 0.295),
            pole: dir(s * 0.29, -0.31, -1),
            rotation: rot(-1.06, -s * 0.36),
            curl: 0.455
          }
    ),
    breath: 0.78,
    strain: 0.492
  };
  const half = i ? 0.48 : 0.389;
  const rise = ease(half, 1, t),
    curl = ease(i ? 0.04 : 0, half, t);
  const out = rise > 0 ? blend(knee, upright, rise) : blend(begin, knee, curl);
  if (curl > 0 && rise === 0) {
    const peel = Math.sin(curl * Math.PI);
    if (i) {
      rollArms(begin, knee, out, curl, f.scale);
      out.feet[0].pole.addScaledVector(spatial(h.origin, h.yaw).dir(0.64, -0.55, -0.52), peel);
    } else {
      out.hands[1].point.addScaledVector(spatial(h.origin, h.yaw).dir(-0.042, 0.212, -0.143), peel);
    }
    out.hip.addScaledVector(dir(i ? -0.202 : 0.164, i ? 0.026 : 0.103, i ? 0.071 : -0.028), peel);
    for (const [j, leg] of out.feet.entries()) {
      const swing = j === plant ? ease(0.04, half * 0.87, t) : ease(0.11, half, t);
      leg.point.copy(begin.feet[j].point).lerp(knee.feet[j].point, swing);
      if (j === plant) leg.point.y += 0.047 * Math.sin(swing * Math.PI);
    }
  } else if (rise > 0) {
    const leg = out.feet[1 - plant];
    leg.point.y += 0.072 * Math.sin(Math.PI * rise);
  }
  return out;
}

export function tapOnMat(h: Grip, elapsed: number) {
  const f = h.under;
  const mat = spatial(h.origin, h.yaw);
  const out = canvas(h, false, 1);
  const free = out.hands[0];
  const pat = wave(0.016, 0.207, 0.228, 0.321, elapsed) + wave(0.322, 0.421, 0.457, 0.596, elapsed);
  const reach = ease(0, 0.193, elapsed);
  free.point.lerp(mat.pt(0.346, 0.192 - 0.137 * pat, -0.599 * f.scale), reach);
  free.point.addScaledVector(mat.dir(0.094, 0.094, -0.067), Math.sin(reach * Math.PI));
  free.pole.lerp(mat.dir(1, 0.06, 1.3), reach);
  const turn = fist(-1, mat.dir(-0.87, 0.64, -0.55), mat.dir(0.48, 0.46, 0.37));
  const flat = fist(-1, mat.dir(-0.47, -0.029, -1), mat.dir(0, -1, 0));
  free.rotation.slerp(turn, reach).slerp(turn.slerp(flat, reach), reach);
  free.curl = mix(free.curl, 0.055, reach);
  pose(f, out);
  const lift = ease(0.34, 0.83, elapsed);
  const upper = canvas(h, true, 1);
  upper.hip.addScaledVector(mat.dir(0.078, 0.068, 0), lift);
  upper.chest.slerp(mat.rot(-0.71, Math.PI / 2, 0.06), lift);
  upper.spine.slerp(mat.rot(-0.71, Math.PI / 2), lift);
  upper.head.slerp(mat.rot(-0.66, Math.PI / 2), lift);
  upper.hands[1].point.addScaledVector(mat.dir(0.192, 0.16, 0), lift);
  upper.hands[1].curl *= 1 - lift;
  pose(h.top, upper);
}

// The defender turns away from the load and swings the legs clear.
function rollBack(h: Grip, end: Form, out: Form, body: number, flight: number) {
  const { dir } = spatial(h.origin, h.yaw);
  out.hip.addScaledVector(dir(-0.11, 0.104, -0.075), flight);
  rollArms(h.start[1], end, out, body, h.under.scale);
  out.hands[0].point.addScaledVector(v(-0.264, -0.186, 0.114).applyQuaternion(out.chest), flight);
  for (const [j, leg] of out.feet.entries()) {
    leg.point.addScaledVector(dir(j ? -0.36 : -0.185, j ? 0.108 : 0.098, j ? 0 : -0.11), flight);
    leg.pole.addScaledVector(dir(j ? -0.64 : -0.44, 0, j ? -0.049 : -0.75), flight);
  }
}

// Keep a hand on the turning shoulder until the wrist is in reach.
function drive(h: Grip, end: Form, out: Form, flight: number) {
  const { under, age } = h;
  const { dir } = spatial(h.origin, h.yaw);
  const contact = (x: number, y: number, z: number) =>
    v(x, y, z).multiplyScalar(under.scale).applyQuaternion(under.form.chest).add(under.points.chest);
  out.hip.addScaledVector(dir(0.206, 0.086, 0.042), flight);
  const shoulder = contact(-0.239 + 0.415 * ease(0.222, 0.498, age), 0.095, -0.114);
  out.hands[1].point.lerp(shoulder, wave(0.096, 0.248, 0.451, 0.613, age));
  const ribs = contact(0.192, 0.14 - 0.204 * ease(0.145, 0.402, age), -0.123);
  out.hands[0].point.lerp(ribs, wave(0.096, 0.26, 0.297, 0.54, age));
  out.hands[0].pole.addScaledVector(dir(-0.73, -0.542, 0.411), flight);

  // Step around the knees, then draw the trailing boot under the hip.
  for (const [j, leg] of out.feet.entries()) {
    const swing = j ? ease(0.096, 0.382, age) : ease(0.3, 0.664, age);
    const foot = h.start[0].feet[j],
      final = end.feet[j];
    const arc = Math.sin(Math.PI * swing);
    leg.point.copy(foot.point).lerp(final.point, swing);
    leg.rotation.copy(foot.rotation).slerp(final.rotation, swing);
    leg.curl = mix(foot.curl, final.curl, swing);
    if (j) {
      leg.point.addScaledVector(dir(0.108, 0.089, 0.177), arc);
      leg.point.addScaledVector(dir(0, 0, 0.214), wave(0.156, 0.367, 0.378, 0.596, age));
    } else {
      leg.point.addScaledVector(dir(0.25, 0.055, -0.32), arc);
      leg.pole
        .addScaledVector(dir(1.84, -0.49, 0.59), wave(0.113, 0.268, 0.33, 0.497, age))
        .addScaledVector(dir(1.27, -1.05, 1.8), wave(0.318, 0.491, 0.527, 0.656, age));
    }
  }
}

export function onMat(h: Grip) {
  const holds = h.phase === 'tie' ? clinch(h) : null;
  const falling = h.phase === 'cast' || h.phase === 'down';
  const u = falling ? ease(0, 0.654, h.age) : holds ? ease(0, 0.217, h.age) : 1;
  // Pose the lower cadet first to get the moving contact points.
  for (let i = 1; i >= 0; --i) {
    const f = i ? h.under : h.top;
    if (h.phase === 'down' && i === 0) {
      // Finish the step even though the gait clock has stopped.
      const stop = standing(f);
      for (const [j, leg] of stop.feet.entries()) {
        leg.point.y = 0.086 * f.scale;
        leg.rotation.copy(q(0, f.gait[j].yaw));
        leg.curl = 0;
      }
      pose(f, blend(h.start[0], stop, ease(0.025, 0.453, h.age)));
      continue;
    }
    if (h.phase === 'rise') {
      pose(f, rise(h, i, f));
      continue;
    }
    const end = holds ? holds[i] : canvas(h, !i, u);
    const body = h.phase === 'down' ? ease(0.056, 0.603, h.age) : !i && falling ? ease(0.096, 0.664, h.age) : u;
    const out = blend(h.start[i], end, body);
    if (falling && body > 0 && body < 1) {
      const flight = Math.sin(body * Math.PI);
      if (h.phase === 'down') {
        // The struck rider sits back over the heels. Keep a boot in
        // contact until the hips and shoulders take the weight.
        out.hip.y -= 0.143 * flight;
        for (const [j, leg] of out.feet.entries()) {
          const swing = ease(j ? 0.18 : 0.25, 0.599, h.age);
          leg.point.copy(h.start[i].feet[j].point).lerp(end.feet[j].point, swing);
          leg.point.y += Math.sin(swing * Math.PI) * (j ? 0.038 : 0.074);
        }
      } else if (i === 1) rollBack(h, end, out, body, flight);
      else drive(h, end, out, flight);
    }
    f.pos.set(out.hip.x, 0, out.hip.z);
    pose(f, out);
  }
  if (h.phase === 'tie') takeBlade(h);
}
