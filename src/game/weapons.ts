import { Quaternion } from 'three';
import { v, q, ease } from './frame';
import type { Fighter } from './fighters';

export const bladeLength = 0.316;

// Hilt and sheath share a socket in the local frame of the moving belt.
export const sockets = [
  { point: v(0.211, 0.104, -0.032), axis: v(0.02, -0.99, 0.151) },
  { point: v(0.195, 0.107, 0.096), axis: v(0.018, -0.91, 0.415) },
  { point: v(0.108, 0.084, -0.177), axis: v(-0.966, -0.211, -0.094) }
].map(({ point, axis }, i) => ({
  point,
  axis: axis.normalize(),
  rotation: new Quaternion().setFromUnitVectors(v(0, 1, 0), axis).multiply(q(0, i === 2 ? 0.1 : Math.PI / 2, 0))
}));

export function beltHilt(f: Fighter, index: number) {
  const { point, axis } = sockets[index];
  return point
    .clone()
    .multiplyScalar(f.scale)
    .addScaledVector(axis, index === f.blades[0] ? -f.beltPull : 0)
    .applyQuaternion(f.form.pelvis)
    .add(f.form.hip);
}

export function heldBlade(f: Fighter) {
  const base = f.points.hands[1].fist;
  const fingers = v(0, -1, 0)
    .applyQuaternion(q(0, 0, 0.424))
    .applyQuaternion(f.form.hands[1].rotation);
  const axis = fingers.add(v(0, 0.24, 0)).normalize();
  if (f.move === 'draw') {
    const socket = sockets[f.drawn];
    const r = f.form.pelvis.clone().multiply(socket.rotation);
    const aim = new Quaternion().setFromUnitVectors(v(0, 1, 0), axis);
    r.slerp(aim, ease(0.255, 0.407, f.age));
    axis.set(0, 1, 0).applyQuaternion(r);
  }
  return { base, axis, tip: base.clone().addScaledVector(axis, bladeLength) };
}
