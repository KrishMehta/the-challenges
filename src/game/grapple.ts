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

function tie(h: Grip, attacker: boolean): Form {
  const f = attacker ? h.top : h.under;
  const other = attacker ? h.under : h.top;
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
        point: pt(
          side * (high ? 0.148 : 0.246) + 0.066,
          other.scale * (high ? 1.294 : 1.126) - 0.062,
          -(high ? 0.254 : 0.092)
        ),
        pole: dir(side * 0.82, high ? 0.21 : -0.6, 0.56),
        rotation: fist(side, dir(0.15, 0.06, -1), dir(-side, -0.28, 0.15)),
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
  const arch = 0.053 * force + 0.014 * Math.sin(h.age * 7);
  const twist = side * 0.428;
  const down = h.phase === 'down';
  const t = attacker ? h.top : h.under;
  const arc = Math.sin(fall * Math.PI);
  if (!attacker) {
    return {
      hip: pt(0.018 * side, 0.156 * k + arch + 0.048 * arc, 0.019 * k),
      pelvis: rot(Math.PI * 0.5 - 0.079 * force, Math.PI, twist * 0.2).multiply(q(0, twist * 0.43, 0)),
      spine: rot(1.62 + 0.08 * force, Math.PI, 0.19 * twist).multiply(q(0, twist * 0.84, 0)),
      chest: rot(1.619, Math.PI, 0.16 * twist).multiply(q(0, twist, 0)),
      neck: rot(1.514, Math.PI, 0.138 * twist - 0.06).multiply(q(0, twist * 0.61, 0)),
      head: rot(down ? 1.481 : 1.26, Math.PI + 0.12, 0.41 + 0.16 * side).multiply(q(0, twist * 0.64, 0)),
      hands: sides.map(s => {
        const pinned = s === 1;
        const point = down
          ? pt(-s * 0.52, 0.099, -0.232 * k)
          : pinned
            ? pt(-0.402 + 0.031 * side, 0.089 + 0.046 * force, -0.52 * k)
            : pt(0.19 + lean * 0.069, 0.471 + arch, -0.247 * k + lean * 0.065);
        return {
          point,
          pole: dir(-s * 0.87, -0.45, 0.68),
          rotation: fist(s, dir(-s * 0.61, 0.09, -0.78), dir(-s * 0.152, 0.95, 0.12)),
          curl: down ? 0.1 : 0.42
        };
      }),
      feet: sides.map(s => ({
        point: pt(
          -s * (0.243 + 0.067 * force) * k,
          (down ? 0.117 : 0.087) * k + (down ? 0 : arc * (s > 0 ? 0.312 : 0.149)),
          k * (down ? 0.828 : 0.617 + s * 0.109 - 0.095 * force)
        ),
        pole: dir(-s * 0.32, 1, 0.28),
        rotation: rot(down ? 1.23 : 0.025, Math.PI + s * 0.37),
        curl: 0
      })),
      breath: 0.88,
      strain: down ? 1 : 0.59
    };
  }
  const straddle = spatial(h.origin, h.yaw + Math.PI / 2);
  const press = h.pressure;
  const lift = 0.066 * force - 0.036 * press;
  const offset = 0.072 * lean;
  return {
    hip: pt(0.457 * t.scale, 0.456 * t.scale + lift - 0.04 * arc, -0.284 * k + offset * 0.61),
    pelvis: straddle.rot(-0.772, 0.021, lean * 0.12),
    spine: straddle.rot(-1.11, -0.033, lean * 0.15),
    chest: straddle.rot(-1.23 + lift, -0.16, lean * 0.197),
    neck: straddle.rot(-1.07, 0.051, 0.028),
    head: straddle.rot(-0.921, -0.27, 0.039),
    hands: sides.map(s => ({
      point:
        s > 0
          ? pt(-0.348 + 0.031 * side, 0.162 + 0.046 * force, -0.508 * k)
          : pt(0.238 + 0.038 * side, 0.1 + 0.046 * force, 0.014 * k),
      pole: dir(-0.08, 0.26, s > 0 ? -0.72 : 0.75),
      rotation: fist(s, dir(-0.72, -0.413, -0.09), dir(0.25, -0.77, 0.27)),
      curl: 0.72
    })),
    feet: sides.map(s => ({
      point: pt(0.841 * t.scale, 0.215 * t.scale, -0.305 * k - s * 0.345),
      pole: dir(-1, -0.28, -s * 0.37),
      rotation: straddle.rot(-1.19, -s * 0.26),
      curl: 0.41
    })),
    breath: 0.75,
    strain: 0.291
  };
}

export const riseTime = (h: Grip) => (h.fromFloor ? 1.32 : 0.72);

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
    hip: pt(i ? -0.071 : 0.06, i ? 0.37 : 0.462, -0.173),
    pelvis: rot(-0.361, i ? 0.195 : -0.21),
    spine: rot(-0.684, i ? 0.12 : -0.21),
    chest: rot(-0.885, i ? -0.21 : 0.19),
    neck: rot(-0.52),
    head: rot(-0.314),
    hands: sides.map((s, j) => {
      const post = j !== plant;
      return {
        point: post ? pt(0.365 * s, 0.135, -0.57) : pt(0.167 * s, 0.728, -0.758),
        pole: dir(s * 0.75, -0.45, 0.55),
        rotation: fist(s, dir(0, post ? -0.52 : 0.13, -1), dir(-s * 0.35, post ? -1 : 0.67, 0.2)),
        curl: post ? 0.13 : 0.54
      };
    }),
    feet: sides.map((s, j) =>
      j === plant
        ? upright.feet[j]
        : {
            point: pt(0.248 * s, 0.196, 0.295),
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
    out.hip.addScaledVector(dir(i ? -0.202 : 0.164, i ? -0.019 : 0.103, i ? 0.071 : -0.028), Math.sin(curl * Math.PI));
    for (const [j, leg] of out.feet.entries()) {
      const swing = j === plant ? ease(0.04, half * 0.87, t) : ease(0.11, half, t);
      leg.point.copy(begin.feet[j].point).lerp(knee.feet[j].point, swing);
      leg.point.y += 0.112 * Math.sin(swing * Math.PI);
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
  const reach = ease(0, 0.164, elapsed);
  free.point.lerp(mat.pt(0.367, 0.216 - 0.15 * pat, -0.709 * f.scale), reach);
  free.rotation.slerp(fist(-1, mat.dir(0.29, -0.029, -1), mat.dir(0, -1, 0)), reach);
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

export function onMat(h: Grip) {
  for (const [i, f] of [h.top, h.under].entries()) {
    if (h.phase === 'down' && i === 0) {
      pose(f, blend(h.start[0], standing(f), ease(0.025, 0.453, h.age)));
      continue;
    }
    if (h.phase === 'rise') {
      pose(f, rise(h, i, f));
      continue;
    }
    const tieUp = h.phase === 'tie',
      falling = h.phase === 'cast' || h.phase === 'down';
    const u = falling ? ease(0, 0.654, h.age) : tieUp ? ease(0, 0.217, h.age) : 1;
    const end = tieUp ? tie(h, !i) : canvas(h, !i, u);
    const body = h.phase === 'down' ? ease(0.056, 0.603, h.age) : !i && falling ? ease(0.096, 0.664, h.age) : u;
    const out = blend(h.start[i], end, body);
    if (falling && u > 0 && u < 1 && body > 0 && body < 1) {
      const flight = Math.sin(u * Math.PI);
      if (h.phase === 'down') {
        // The struck rider sits back over the heels. Keep a boot in
        // contact until the hips and shoulders take the weight.
        out.hip.y -= 0.143 * flight;
        for (const [j, leg] of out.feet.entries()) {
          const swing = ease(j ? 0.18 : 0.25, 0.599, h.age);
          leg.point.copy(h.start[i].feet[j].point).lerp(end.feet[j].point, swing);
          leg.point.y += Math.sin(swing * Math.PI) * (j ? 0.038 : 0.074);
        }
      } else if (i === 1) {
        out.hip.y += 0.104 * flight;
        out.hip.addScaledVector(spatial(h.origin, h.yaw).dir(-0.138, 0, -0.162), flight);
        for (const leg of out.feet) leg.point.y += 0.136 * flight;
      } else {
        const drive = spatial(h.origin, h.yaw);
        out.hip.addScaledVector(drive.dir(0.238, 0.096, 0.094), flight);
        for (const [j, leg] of out.feet.entries()) {
          const swing = Math.sin(Math.PI * ease(j ? 0.21 : 0.02, j ? 1 : 0.79, u));
          leg.point.addScaledVector(drive.dir(0.15, 0.097, 0), swing);
        }
      }
    }
    f.pos.set(out.hip.x, 0, out.hip.z);
    pose(f, out);
  }
  if (h.phase === 'tie') takeBlade(h);
}
