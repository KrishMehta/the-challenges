import { type Fighter, fighter, pose } from './fighters';
import { clamp, delta, front, heading, step, v } from './frame';
import { standing, stepFeet } from './motion';

export function place(id: number, x: number, z: number, yaw = 0, mode: Fighter['mode'] = 'rest') {
  const actor = fighter(id, z, yaw);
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
  pose(f, standing(f));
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
  const form = standing(f);
  form.chest.multiply(spatialPitch(-0.167 * react));
  for (const [i, hand] of form.hands.entries()) {
    hand.point.addScaledVector(front(f.yaw), react * 0.186);
    hand.point.y += react * (i ? 0.197 : 0.293);
    hand.curl += react * 0.33;
  }
  pose(f, form);
}
import { q as spatialPitch } from './frame';

export const lectern = v(0, 0, -3.92);
export const patrol = v(-2.71, 0, -1.42);
export const shift = (time: number) => -Math.PI / 2 + 0.97 * Math.cos(time * 1.249);
export const watchDuration = 16;
export function exposed(p: ReturnType<typeof v>, time: number) {
  const distance = p.distanceTo(patrol);
  return distance < 0.79 || (distance < 5.48 && Math.abs(delta(heading(patrol, p) - shift(time))) < 0.443);
}
