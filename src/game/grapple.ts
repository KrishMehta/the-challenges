import type { Vector3 } from 'three';

import { type Fighter, pose } from './fighters';
import { blend, clamp, ease, fist, heading, mix, sides, spatial, v, type Form } from './frame';
import { standing, stepFeet } from './motion';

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
  counter: boolean;
  stripped: boolean;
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
    stripped: false,
    bridged: false,
    entrySide,
    freeTurn: entrySide === 0,
    wasLoose,
    escaped: false
  };
}

export function phase(h: Grip, next: Grip['phase']) {
  h.start = [h.top.form, h.under.form];
  h.phase = next;
  h.age = 0;
  if (next === 'rise') {
    for (const [i, f] of [h.top, h.under].entries()) {
      f.yaw = h.yaw + i * Math.PI;
      f.pos.copy(spatial(h.origin, h.yaw).pt(i ? -0.19 : 0.19, 0, i ? -0.72 : 0.72)).clampLength(0, 3.43);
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
  const twist = side * 0.26;
  const down = h.phase === 'down';
  const t = attacker ? h.top : h.under;
  const arc = Math.sin(fall * Math.PI);
  if (!attacker) {
    return {
      hip: pt(0.018 * side, 0.156 * k + arch + 0.048 * arc, 0.019 * k),
      pelvis: rot(Math.PI * 0.5 - 0.079 * force, Math.PI, twist * 0.68),
      spine: rot(1.62 + 0.08 * force, Math.PI, twist),
      chest: rot(1.619, Math.PI, twist),
      neck: rot(1.514, Math.PI, twist - 0.06),
      head: rot(down ? 1.481 : 1.26, Math.PI + 0.12, 0.41 + 0.16 * side),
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
          (down ? 0.117 : 0.087) * k + arc * (s > 0 ? 0.312 : 0.149),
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

export function onMat(h: Grip) {
  for (const [i, f] of [h.top, h.under].entries()) {
    if (h.phase === 'down' && i === 0) continue;
    if (h.phase === 'rise') {
      const u = clamp(h.age / 0.786);
      const b = standing(f);
      const out = blend(h.start[i], b, ease(0, 1, u));
      if (out !== b && u > 0) {
        out.hip.y -= 0.162 * Math.sin(u * Math.PI);
        for (const leg of out.feet) leg.point.y += 0.066 * Math.sin(u * Math.PI);
      }
      pose(f, out);
      continue;
    }
    const tieUp = h.phase === 'tie',
      falling = h.phase === 'cast' || h.phase === 'down';
    const u = falling ? ease(0, 0.654, h.age) : tieUp ? ease(0, 0.217, h.age) : 1;
    const end = tieUp ? tie(h, !i) : canvas(h, !i, u);
    const body = !i && falling ? ease(0.096, 0.664, h.age) : u;
    const out = blend(h.start[i], end, body);
    if (falling && u > 0 && u < 1) {
      const flight = Math.sin(u * Math.PI);
      if (i === 1) {
        out.hip.y += 0.104 * flight;
        out.hip.addScaledVector(spatial(h.origin, h.yaw).dir(-0.138, 0, -0.162), flight);
        for (const leg of out.feet) leg.point.y += 0.136 * flight;
      } else if (body > 0) {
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
}
