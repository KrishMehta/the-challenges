import { pose, type Fighter } from '../game/fighters';
import { clamp, front, q, wave } from '../game/frame';
import { walk } from '../game/venue';

// Poses for the non-interactive portraits only. The bout solver remains
// responsible for every strike, guard and joint during play.
export function faceOff(f: Fighter, other: Fighter, dt: number) {
  const lead = f.id !== 0;
  const time = (f.time + (lead ? 0 : 0.24)) % 8.45;
  const check = wave(1.89, 2.34, 2.61, 3.07, time) + wave(6.2, 6.62, 6.78, 7.08, time);
  const feint = wave(4.13, 4.45, 4.5, 4.97, time);
  const press = (lead ? check : -check) * 0.021 + (lead ? -feint * 0.018 : feint * 0.035);
  f.guard = 0.27 + 0.12 * Math.sin(f.time * 1.91 + f.id * 0.63) + (lead ? feint : check) * 0.41;
  f.focus = clamp((other.scale / f.scale - 1) * 1.5, -0.2, 0.24);
  walk(f, 0, 0, f.yaw, dt);
  const form = f.form;
  const forward = front(f.yaw);
  const rock = Math.sin(f.time * 1.58 + f.id);
  form.hip.addScaledVector(forward, press + 0.012 * rock);
  form.hip.y -= 0.018 + 0.013 * rock + 0.023 * check;
  form.chest.multiply(q(-0.042 * rock, (lead ? check : feint) * 0.12));
  form.head.multiply(q(0.024 * rock, 0.025 * rock, -0.018 * Math.cos(time * 1.5)));
  for (const [i, hand] of form.hands.entries()) {
    hand.point.addScaledVector(forward, press + (i ? 0.017 * rock : (lead ? check : feint) * 0.067));
    hand.point.y += 0.016 * Math.sin(f.time * 2.14 + i + f.id) - (lead ? 0.017 : 0.026);
  }
  pose(f, form);
}

export function conversationPose(f: Fighter, other: Fighter, dt: number) {
  if (f.mode === 'spar') return faceOff(f, other, dt);
  walk(f, 0, 0, f.yaw, dt);
  const t = f.time + f.id * 0.45;
  const nod = wave(1.7, 2.16, 2.25, 2.87, t % 7.23);
  const form = f.form;
  form.head.multiply(
    q(
      clamp(1.15 * (other.scale / f.scale - 1), -0.21, 0.245) - nod * 0.072,
      0.05 * Math.sin(0.91 * t),
      0.034 * Math.cos(0.72 * t)
    )
  );
  form.chest.multiply(q(0.013 * Math.sin(t), 0.026 * Math.sin(t * 0.71)));
  pose(f, form);
}
