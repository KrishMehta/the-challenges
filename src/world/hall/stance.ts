import { Euler, Matrix4, Quaternion, Vector3 } from 'three';

// A reduced projection of the 46-joint rig for the cadets outside the ring.
// Each palette row carries sixteen 3 x 4 skin transforms in metres.
export const stride = 16 * 12;
const down = new Vector3(0, -1, 0);
const matrix = new Matrix4();
const rotation = new Quaternion(),
  correction = new Quaternion();
const shoulder = new Vector3(),
  foot = new Vector3(),
  socket = new Vector3(),
  fist = new Vector3();
const hip = new Vector3(),
  chest = new Vector3(),
  neck = new Vector3(),
  head = new Vector3();
const bend = new Vector3(),
  axis = new Vector3(),
  delta = new Vector3();
const chestRot = new Quaternion(),
  headRot = new Quaternion();
const angles = new Euler(0, 0, 0, 'YXZ');
const proximal = new Vector3(),
  distal = new Vector3(),
  side = new Vector3();
const palm = new Vector3(),
  fingers = new Vector3();
const lowerRot = new Quaternion(),
  wristRot = new Quaternion(),
  grip = new Quaternion();

// The common sleeve bind fans out by 0.424 radians. Fold the palm against
// the other arm at rest, then square up the knuckles in a fighting stance.
function hand(q: Quaternion, s: number, fx: number, fy: number, fz: number, px: number, py: number, pz: number) {
  fingers.set(fx, fy, fz).normalize().negate();
  palm.set(px, py, pz).multiplyScalar(-s).cross(fingers).normalize();
  side.crossVectors(fingers, palm).normalize();
  return q.setFromRotationMatrix(matrix.makeBasis(side, fingers, palm)).multiply(correction);
}
function wrist(i: number, p: Stance) {
  const s = 2 * i - 1;
  if (p.style === 1) hand(wristRot, s, -s * 0.83, 0.21, 0.38, -s * 0.32, 0.19, 0.86);
  else if (p.style === 2 && i) hand(wristRot, s, -s * 0.25, -0.88, -0.41, -s * 0.95, 0.18, 0.19);
  else if (p.style === 3) hand(wristRot, s, -s * 0.93, -0.19, 0.11, -s * 0.13, 0.21, 0.86);
  else if (p.style === 4 && !i) hand(wristRot, s, 0.27, 0.72, 0.04, 0.22, -0.25, 0.75);
  else if (p.style === 5) hand(wristRot, s, -s * 0.84, -0.14, -0.07, 0.38 * s, 0.04, -0.89);
  else hand(wristRot, s, -0.18 * s, -0.94, -0.32, -s, 0, 0.29);
  if (i && (p.style === 0 || p.style === 4)) {
    wristRot.slerp(hand(grip, s, -0.36, 0.83, 0.11, -0.41, -0.14, 0.71), p.relax);
  }
  if (p.guard > 0.001) {
    const active = Math.max(0, p.strike * s);
    hand(grip, s, -0.26 * s, 0.46 - 0.37 * active, -0.8, -0.98 * s, -0.17 - 0.67 * active, 0.28);
    wristRot.slerp(grip, p.guard);
  }
  return wristRot;
}

function setBone(
  palette: Float32Array,
  base: number,
  slot: number,
  x: number,
  y: number,
  z: number,
  offset: Vector3,
  q: Quaternion
) {
  const m = matrix.makeRotationFromQuaternion(q).elements;
  const j = base + 12 * slot;
  for (let k = 0; k < 3; k++) {
    const i = j + 4 * k;
    palette[i] = m[k];
    palette[i + 1] = m[k + 4];
    palette[i + 2] = m[k + 8];
    palette[i + 3] = offset.getComponent(k) - x * m[k] - y * m[k + 4] - z * m[k + 8];
  }
}

function limb(
  palette: Float32Array,
  base: number,
  start: Vector3,
  target: Vector3,
  s: number,
  upper: number,
  arm: boolean,
  width: number,
  p: Stance
) {
  const a = arm ? 0.309 : 0.423,
    b = arm ? 0.268 : 0.427;
  const l = Math.min(axis.subVectors(target, start).length(), a + b - 0.0005);
  axis.normalize();
  const along = (l * l + a * a - b * b) / (2 * Math.max(l, 0.001));
  const radial = Math.sqrt(Math.max(0, a * a - along * along));
  if (arm && p.style === 1) bend.set(0.12 * s, -0.91, -0.66 + 0.99 * p.guard);
  else if (arm && p.style === 5) bend.set(0.27 * s, -1, 0.88 - 0.45 * p.guard);
  else if (arm) bend.set(s * 0.47, -1, 0.48);
  else bend.set(s * 0.32, 0, -1);
  bend.addScaledVector(axis, -axis.dot(bend)).normalize().multiplyScalar(radial);
  bend.addScaledVector(axis, along).add(start);
  correction.setFromEuler(angles.set(0, 0, arm ? -0.424 * s : 0));
  const y = arm ? 1.424 : 0.943;
  proximal.subVectors(bend, start).normalize();
  distal.subVectors(target, bend).normalize();
  rotation.setFromUnitVectors(down, proximal).multiply(correction);
  setBone(palette, base, upper, s * width, y, 0, start, rotation);
  lowerRot.setFromUnitVectors(proximal, distal).multiply(rotation);
  setBone(
    palette,
    base,
    upper + 1,
    s * (width + (arm ? 0.1271255 : 0)),
    y - (arm ? 0.2816382 : 0.423),
    0,
    bend,
    lowerRot
  );
  if (arm) {
    setBone(palette, base, upper + 2, s * (width + 0.23738), 0.8981, 0, target, wrist((s + 1) / 2, p));
  } else {
    rotation.setFromEuler(angles.set(0, -s * 0.18, 0));
    setBone(palette, base, upper + 2, s * width, 0.093, 0, target, rotation);
  }
}

export interface Stance {
  guard: number;
  shift: number;
  lean: number;
  slip: number;
  strike: number;
  duck: number;
  turn: number;
  pitch: number;
  nod: number;
  alert: number;
  look: number;
  style: number;
  left: Vector3;
  right: Vector3;
  relax: number;
  exhale: number;
}

export function pose(palette: Float32Array, row: number, broad: boolean, p: Stance) {
  const base = row * stride;
  const { guard, lean, slip, strike, duck, turn, alert } = p;
  const hipWidth = broad ? 0.093 : 0.095,
    reach = broad ? 0.198 : 0.18;
  const angle = p.pitch - 0.23 * guard - 0.28 * Math.abs(strike) + 0.16 * duck - 0.11 * alert;
  const twist = turn + strike * 0.51;
  hip.set(p.shift, 0.926 - 0.104 * guard - 0.136 * duck + 0.009 * p.exhale - 0.034 * alert, -lean);
  chestRot.setFromEuler(angles.set(angle, twist, slip));
  rotation.setFromEuler(angles.set(angle * 0.32, twist * 0.46, slip * 0.21));
  setBone(palette, base, 0, 0, 0.943, 0, hip, rotation);
  chest.set(0, 0.277, 0.006).applyQuaternion(rotation).add(hip);
  setBone(palette, base, 1, 0, 1.22, 0.006, chest, chestRot);
  neck.set(0, 0.248, -0.003).applyQuaternion(chestRot).add(chest);
  headRot.setFromEuler(angles.set(p.nod + angle * 0.15 + 0.22 * duck, p.look, slip * 0.52));
  setBone(palette, base, 15, 0, 1.468, 0.003, neck, rotation.copy(chestRot).slerp(headRot, 0.5));
  head.set(0, 0.139, -0.036).applyQuaternion(rotation).add(neck);
  setBone(palette, base, 2, 0, 1.607, -0.033, head, headRot);
  for (let i = 0; i <= 1; i++) {
    const s = i * 2 - 1;
    socket.set(hipWidth * s, 0, 0).add(hip);
    foot.copy(i === 0 ? p.left : p.right);
    limb(palette, base, socket, foot, s, 6 + 6 * i, false, hipWidth, p);

    const punch = Math.max(0, s * strike);
    shoulder
      .set(reach * s, 0.204, -0.006 - 0.042 * punch)
      .applyQuaternion(chestRot)
      .add(chest);
    if (p.style === 1) fist.set(-s * 0.101, 1.159 - 0.043 * s, -0.196);
    else if (p.style === 2 && i) fist.set(0.209, 0.994, -0.042);
    else if (p.style === 3)
      fist.set(s * 0.058 + 0.046 * p.relax, 1.042 + 0.032 * s + 0.116 * p.relax, -0.221 - 0.075 * p.relax);
    else if (p.style === 5) fist.set(0.042 * s, 1.01 + s * 0.028, 0.181);
    else fist.set(s * 0.248, 0.868, -0.044 + 0.027 * p.exhale);
    if (i && (p.style === 0 || p.style === 4)) {
      fist.lerp(delta.set(0.084, 1.554, -0.204), p.relax);
    }
    if (i && p.style === 2) {
      fist.lerp(delta.set(0.19, 1.287, -0.34), p.relax);
    }
    // Anchor folded arms to the rib cage. A hand on the hip should travel
    // mostly with the pelvis while the upper body leans to get a better view.
    if (guard < 1) {
      delta
        .set(fist.x, fist.y - 1.22, fist.z - 0.006)
        .applyQuaternion(chestRot)
        .add(chest);
      fist.x += p.shift;
      fist.z -= lean;
      const follower = p.style === 1 ? 1 : p.style === 4 || p.style === 3 ? 0.76 : 0.28;
      fist.lerp(delta, follower * (1 - guard));
      if (p.style === 4 && !i) {
        fist
          .set(-0.054, broad ? -0.163 : -0.146, -0.133)
          .applyQuaternion(headRot)
          .add(head);
      }
    }
    if (p.style === 5) {
      fist.z += 0.049 * alert;
      fist.x += s * 0.103 * alert;
    } else {
      fist.z -= alert * 0.123;
      fist.y += alert * (p.style === 0 ? 0.52 : 0.18);
    }
    fist.x += guard * ((0.129 - 0.118 * punch) * s + p.shift - fist.x);
    fist.y += guard * (head.y - 0.114 + s * 0.042 + 0.09 * punch - fist.y);
    fist.z += guard * (head.z - 0.253 + s * 0.054 - 0.408 * punch - fist.z);
    delta.subVectors(fist, shoulder);
    if (delta.lengthSq() > 0.575 ** 2) fist.copy(delta.setLength(0.575)).add(shoulder);
    limb(palette, base, shoulder, fist, s, 3 + 6 * i, true, reach, p);
  }
}
