import { Euler, Matrix4, Quaternion, Vector3 } from 'three';

export const step = 1 / 120;
export const sides = [-1, 1] as const;
export type Side = (typeof sides)[number];
export const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
export const q = (pitch = 0, yaw = 0, roll = 0) => new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ'));
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const mix = (a: number, b: number, amount: number) => a + (b - a) * amount;
export const ease = (start: number, end: number, value: number) => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};
export const wave = (a: number, b: number, c: number, d: number, t: number) => ease(a, b, t) * (1 - ease(c, d, t));
export const delta = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
export const right = (yaw: number) => v(Math.cos(yaw), 0, -Math.sin(yaw));
export const front = (yaw: number) => v(-Math.sin(yaw), 0, -Math.cos(yaw));
export const heading = (from: Vector3, to: Vector3) => Math.atan2(from.x - to.x, from.z - to.z);
export const turn = (side: Side) => (side === -1 ? 0 : 1);
export const ground = (p: Vector3) => -0.045 * ease(4.16, 4.29, Math.max(Math.abs(p.x), Math.abs(p.z)));

export interface Limb {
  point: Vector3;
  pole: Vector3;
  rotation: Quaternion;
  curl: number;
}

export interface Form {
  hip: Vector3;
  pelvis: Quaternion;
  spine: Quaternion;
  chest: Quaternion;
  neck: Quaternion;
  head: Quaternion;
  feet: Limb[];
  hands: Limb[];
  breath: number;
  speech?: number;
  strain: number;
}

export function blend(a: Form, b: Form, t: number) {
  if (t >= 1) return b;
  if (t <= 0) return a;
  const limb = (x: Limb, y: Limb): Limb => ({
    point: x.point.clone().lerp(y.point, t),
    pole: x.pole.clone().lerp(y.pole, t),
    rotation: x.rotation.clone().slerp(y.rotation, t),
    curl: mix(x.curl, y.curl, t)
  });
  const r = (x: Quaternion, y: Quaternion) => x.clone().slerp(y, t);
  return {
    hip: a.hip.clone().lerp(b.hip, t),
    pelvis: r(a.pelvis, b.pelvis),
    spine: r(a.spine, b.spine),
    chest: r(a.chest, b.chest),
    neck: r(a.neck, b.neck),
    head: r(a.head, b.head),
    feet: a.feet.map((f, i) => limb(f, b.feet[i])),
    hands: a.hands.map((h, i) => limb(h, b.hands[i])),
    breath: mix(a.breath, b.breath, t),
    strain: mix(a.strain, b.strain, t)
  };
}

export function spatial(origin: Vector3, yaw: number, scale = 1) {
  const rot = q(0, yaw);
  return {
    pt: (x: number, y: number, z: number) => v(x, y, z).multiplyScalar(scale).applyQuaternion(rot).add(origin),
    dir: (x: number, y: number, z: number) => v(x, y, z).applyQuaternion(rot),
    rot: (pitch: number, twist = 0, roll = 0) => rot.clone().multiply(q(pitch, twist, roll))
  };
}

// The portrait rig is bound with the arms splayed 0.424 rad from vertical.
// Point the knuckles along local -Y, the thumb toward local -Z.
export function fist(side: Side, fingers: Vector3, palm: Vector3) {
  const y = fingers.clone().normalize().negate();
  const z = palm.clone().multiplyScalar(-side).cross(y).normalize();
  if (z.lengthSq() < 0.01) z.set(0, 0, 1);
  const x = y.clone().cross(z).normalize();
  const basis = new Matrix4().makeBasis(x, y, z);
  return new Quaternion().setFromRotationMatrix(basis).multiply(q(0, 0, -side * 0.424));
}

export const palmVector = (side: Side, rotation: Quaternion, scale: number) =>
  v(-0.019 * side, -0.082, 0)
    .applyQuaternion(q(0, 0, side * 0.424))
    .applyQuaternion(rotation)
    .multiplyScalar(scale);

// Pass these same analytically posed joints to the renderer and collision tests.
// A reach past full extension stops at the end of the radius.
export function landmarks(pose: Form, scale: number, broad: boolean) {
  const along = (origin: Vector3, rotation: Quaternion, x: number, y: number, z: number) =>
    v(x, y, z).multiplyScalar(scale).applyQuaternion(rotation).add(origin);
  const spine = along(pose.hip, pose.pelvis, 0, 0.104, 0);
  const chest = along(spine, pose.spine, 0, 0.173, 0.006);
  const sternum = along(chest, pose.chest, 0, 0.11, -0.032);
  const neck = along(chest, pose.chest, 0, 0.248, -0.003);
  const skull = along(neck, pose.neck, 0, 0.139, -0.036);
  const head = along(skull, pose.head, 0, 0.012, -0.022);
  const shoulders = sides.map(side => along(chest, pose.chest, (broad ? 0.198 : 0.18) * side, 0.204, -0.006));
  const hands = pose.hands.map(({ point, rotation }, i) => {
    const offset = palmVector(sides[i], rotation, scale);
    const wrist = point.clone().sub(offset);
    const reach = wrist.clone().sub(shoulders[i]);
    const length = reach.length();
    const advance = clamp(length - 0.543 * scale, 0, 0.057 * scale);
    if (length > 0) shoulders[i].addScaledVector(reach, advance / length);
    wrist
      .sub(shoulders[i])
      .clampLength(0.045 * scale, 0.576 * scale)
      .add(shoulders[i]);
    return { wrist, fist: wrist.clone().add(offset) };
  });
  return { head, sternum, chest, hip: pose.hip, shoulders, hands };
}
export type Landmarks = ReturnType<typeof landmarks>;

// Continuous relative motion of two sphere centres. Returns the closest
// separation and fraction of this tick for the impact sound and recoil.
export function sweep(start: Vector3, end: Vector3, prev: Vector3, next: Vector3, radius: number) {
  const r0 = start.clone().sub(prev);
  const d = end.clone().sub(next).sub(r0);
  const t = clamp(-r0.dot(d) / Math.max(d.lengthSq(), 1e-10));
  return r0.addScaledVector(d, t).lengthSq() <= radius * radius ? t : -1;
}
