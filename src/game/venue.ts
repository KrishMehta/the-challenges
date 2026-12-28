import { type Fighter, fighter, pose } from './fighters';
import { clamp, delta, front, heading, q, step, v } from './frame';
import { standing, stepFeet } from './motion';

export function place(id: number, x: number, z: number, yaw = 0, mode: Fighter['mode'] = 'rest', knives = 0) {
  const actor = fighter(id, z, yaw, knives);
  actor.mode = mode;
  actor.pos.x = x;
  stepFeet(actor, 0, true);
  pose(actor, standing(actor));
  return actor;
}

export function walk(f: Fighter, x: number, z: number, target?: number, dt = step) {
  f.time += dt;
  const next = v(x, 0, z);
  const yaw = target ?? (next.lengthSq() > 0.02 ? Math.atan2(-x, -z) : f.yaw);
  f.yaw += clamp(delta(yaw - f.yaw), -dt * 7.8, dt * 7.8);
  f.vel.lerp(next, 1 - Math.exp(-dt * 21));
  f.pos.addScaledVector(f.vel, dt);
  f.blendTime = Math.max(0, f.blendTime - dt);
  const landed = stepFeet(f, dt);
  if (f.mode !== 'spar') {
    // A pivot can need two short steps with the same boot. Lead with the
    // arm opposite the forward boot and let it settle across the plant.
    const span = f.gait[0].foot.clone().sub(f.gait[1].foot).dot(front(f.yaw)) / f.scale;
    const swing = clamp((0.094 - span) / 0.37, -1, 1);
    f.stride += (swing - f.stride) * (1 - Math.exp(-dt * 24));
  }
  pose(f, standing(f));
  return landed;
}

// Shorten the last step before the call. Holding forward at the edge
// of the demonstration should keep both boots on the floor.
export function walkOn(f: Fighter, dx: number, dz: number, yaw: number, line: number) {
  const x = clamp(dx, (-2.41 - f.pos.x) * 9, (2.41 - f.pos.x) * 9);
  const z = clamp(dz, (line - f.pos.z) * 9, (5.23 - f.pos.z) * 9);
  const landed = walk(f, x, z, yaw);
  f.pos.z = clamp(f.pos.z, line, 5.23);
  f.pos.x = clamp(f.pos.x, -2.41, 2.41);
  return landed;
}

export function walkTo(f: Fighter, x: number, z: number, speed = 1.72, face?: number) {
  const path = v(x, 0, z).sub(f.pos);
  const aim = path.length() < 0.34 ? face : undefined;
  path.multiplyScalar(5.7).clampLength(0, speed);
  return walk(f, path.x, path.z, aim);
}

export function look(f: Fighter, point: ReturnType<typeof v>, react: number, dt: number) {
  f.time += dt;
  f.yaw += clamp(delta(heading(f.pos, point) - f.yaw), -0.63 * dt, 0.63 * dt);
  stepFeet(f, dt);
  const form = standing(f);
  form.chest.multiply(q(-0.167 * react));
  for (const [i, hand] of form.hands.entries()) {
    hand.point.addScaledVector(front(f.yaw), react * 0.186);
    hand.point.y += react * (i ? 0.197 : 0.293);
    hand.curl += react * 0.33;
  }
  pose(f, form);
}

export const lectern = v(0, 0, -3.92);
export const patrol = v(-2.71, 0, -1.42);
export const shift = (time: number) => -Math.PI / 2 + 0.97 * Math.cos(time * 1.249);
export const watchDuration = 16;
export const sight = { radius: 5.48, near: 0.79, angle: 0.443, reach: 1.26 };
export function exposed(p: ReturnType<typeof v>, time: number) {
  const distance = p.distanceTo(patrol);
  return (
    distance < sight.near ||
    (distance < sight.radius && Math.abs(delta(heading(patrol, p) - shift(time))) < sight.angle)
  );
}
