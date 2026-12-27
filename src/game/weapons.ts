import { v, q } from './frame';
import type { Fighter } from './fighters';

export const bladeLength = 0.316;
export function heldBlade(f: Fighter) {
  const base = f.points.hands[1].fist;
  const fingers = v(0, -1, 0)
    .applyQuaternion(q(0, 0, 0.424))
    .applyQuaternion(f.form.hands[1].rotation);
  const axis = fingers.add(v(0, 0.24, 0)).normalize();
  return { base, axis, tip: base.clone().addScaledVector(axis, bladeLength) };
}
