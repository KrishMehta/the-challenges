import { Bone, Euler, Quaternion, Vector3, type Skeleton, type SkinnedMesh } from 'three';

import { clamp, mix, fist, ease as envelope, q as angles, sides, v as vec } from '../game/frame';
import { type Fighter, cadets } from '../game/fighters';
import { heldBlade, sockets } from '../game/weapons';
import { postures } from './posture';
import { gaze } from './gaze';
import { squint } from './rivals';

const { abs, max, min, sqrt, sin, cos } = Math;
const bindArm = 0.424;

/** Joint transforms in rider space, independent of the scene graph and camera.
 * Solve both arms and legs without updating the whole hierarchy repeatedly. */
class Joint {
  readonly position = vec();
  readonly rotation = new Quaternion();
  readonly bind: Vector3;

  constructor(
    readonly bone: Bone,
    readonly parent?: Joint
  ) {
    this.bind = bone.position.clone();
    this.local();
  }

  origin() {
    this.position.copy(this.bone.position);
    if (this.parent) this.position.applyQuaternion(this.parent.rotation).add(this.parent.position);
    return this.position;
  }

  local(x = 0, y = 0, z = 0) {
    this.origin();
    this.bone.quaternion.setFromEuler(new Euler(x, y, z, 'YXZ'));
    this.rotation.copy(this.bone.quaternion);
    if (this.parent) this.rotation.premultiply(this.parent.rotation);
  }

  // The glove and exposed hand share bind points. Move a rotation to
  // the crease of this hand by translating the joint by p - R p.
  pivot(rotation: Quaternion, offset: Vector3) {
    this.bone.position.copy(this.bind).add(offset).sub(offset.applyQuaternion(rotation));
    this.origin();
    this.bone.quaternion.copy(rotation);
    this.rotation.copy(rotation).premultiply(this.parent!.rotation);
  }

  absolute(q: Quaternion) {
    this.origin();
    this.rotation.copy(q);
    this.bone.quaternion.copy(q);
    if (this.parent) this.bone.quaternion.premultiply(this.parent.rotation.clone().invert());
  }
}

/** Law-of-cosines solve. The pole is the preferred direction of the bent
 * elbow or knee. Clamping the reach avoids flipping at full extension. */
function reach(upper: Joint, lower: Joint, end: Joint, target: Vector3, pole: Vector3) {
  const first = lower.bind.length(),
    second = end.bind.length();
  const axis = target.clone().sub(upper.origin());
  const length = clamp(axis.length(), abs(first - second) + 0.002, first + second - 0.0004);
  axis.normalize();
  const forward = (length * length + first * first - second * second) / (2 * length);
  const bend = sqrt(max(0, first * first - forward * forward));
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  const proximal = axis.clone().multiplyScalar(forward).addScaledVector(pole, bend);
  const distal = axis.multiplyScalar(length).sub(proximal);
  upper.absolute(new Quaternion().setFromUnitVectors(lower.bind.clone().normalize(), proximal.normalize()));
  lower.absolute(new Quaternion().setFromUnitVectors(end.bind.clone().normalize(), distal.normalize()));
}

// Orient the upper sleeve in the plane of the lift. Near the crown of the
// head a shortest-arc rotation alone is ambiguous. External rotation keeps
// the armoured seam on the outside, even when a bar swings behind the body.
function sleeve(arm: Joint, fore: Joint, hand: Joint, chest: Joint, side: number) {
  const humerus = fore.bind.clone().normalize().applyQuaternion(arm.rotation);
  const radius = hand.bind.clone().normalize().applyQuaternion(fore.rotation);
  const relative = humerus.clone().applyQuaternion(chest.rotation.clone().invert());
  const lift = envelope(0.06, 0.841, relative.y);
  const axle = vec(mix(-relative.z, 1, lift), 0, relative.x * (1 - lift));
  if (axle.lengthSq() < 0.000001) axle.x = 1;
  const roll = new Quaternion().setFromAxisAngle(axle.normalize(), Math.acos(clamp(-relative.y, -1, 1)));
  const direction = vec(0, -1, 0).applyQuaternion(roll);
  roll.premultiply(new Quaternion().setFromUnitVectors(direction, relative));
  roll.multiply(angles(0, 0, -side * bindArm)).premultiply(chest.rotation);
  arm.absolute(roll);
  fore.absolute(new Quaternion().setFromUnitVectors(humerus, radius).multiply(roll));
  return lift;
}

// Curl the fingers over the palm and oppose the thumb across the index
// and middle fingers. Work in the hand frame before applying the bind splay.
function knuckles(bones: Record<string, Joint>, side: number, key: string, curl: number, size: number) {
  const basis = angles(0, 0, side * bindArm);
  const hinge = (slope: number, turn: number) =>
    new Quaternion().setFromAxisAngle(vec(0, slope, 1).normalize().applyQuaternion(basis), -side * curl * turn);
  const offset = (x: number, y: number, z: number) => vec(x * side, y, z).applyQuaternion(basis);
  bones['Fingers' + key].pivot(hinge(0.102, 1.022), offset(-0.011 * size, 0.091 - 0.091 * size, 0));
  bones['Tips' + key].pivot(hinge(0.138, 1.629), offset(0.011 - 0.021 * size, 0.117 - 0.122 * size, 0));
  const thumb = min(1, 1.03 * curl);
  const roll = angles(0.31 * thumb, side * 1.52 * thumb, -side * 0.3 * thumb);
  roll.premultiply(basis).multiply(basis.clone().invert());
  const tuck = envelope(1, 1.2, curl) * 0.004;
  const pad = offset(0.012 - 0.026 * size + tuck, 0.048 - 0.048 * size, 0.04 - 0.036 * size - tuck);
  bones['Thumb' + key].pivot(roll, pad);
}

const guardRotation = fist(1, vec(-0.24, 0.85, -0.46), vec(-1, 0.02, 0.39));
const forward = vec(0, 0, -1);

// Each sheath opens at a different angle. Turn the wrist around the actual
// hilt, keeping it between the closed fingers and the pad of the thumb.
function gripBlade(f: Fighter, axis: Vector3, weight: number, size: number) {
  const drawing = f.move === 'draw';
  const facing = angles(0, f.yaw);
  const aim = axis.clone().applyQuaternion(facing.clone().invert());
  // The blade leaves its socket on this same interval in heldBlade.
  const raised = drawing ? envelope(0.255, 0.407, f.age) : 1;
  const { fist, wrist } = f.points.hands[1];
  const shoulder = f.points.shoulders[1];
  const reach = fist.distanceTo(shoulder) / f.scale;
  const slot = f.drawn < 0 ? f.blades[0] : f.drawn;
  const atBelt = [-2.64, -2.62, 1.53][slot] ?? 0;
  const roll = mix(atBelt, mix(-0.37, 0.32, envelope(0.424, 0.622, reach)), raised);
  const basis = new Quaternion()
    .setFromUnitVectors(forward, aim)
    .premultiply(facing)
    .multiply(angles(0, 0, roll))
    .multiply(angles(0.465));
  const target = fist.clone().sub(vec(-0.038, -0.07, 0).multiplyScalar(size * f.scale).applyQuaternion(basis));
  const end = basis.multiply(angles(0, 0, -bindArm));
  const rest = drawing ? facing.clone().multiply(guardRotation) : f.form.hands[1].rotation.clone();
  // Bring the thumb past the ribs on the way to the two vertical sockets.
  const mid = facing.multiply(angles(0.914, 0, -bindArm));
  const rotation =
    !drawing || slot > 1
      ? rest.slerp(end, weight)
      : rest.slerp(mid, weight).slerp(mid.slerp(end, weight), weight);
  // Slide down the handle to accommodate a fully extended thrust.
  const span = target.clone().sub(shoulder).multiplyScalar(1 / f.scale);
  const margin = Math.max(0.53, axis.dot(span.clone().normalize()));
  target.addScaledVector(axis, -clamp((span.length() - 0.576) / margin, 0, 0.024) * f.scale);
  return { wrist: wrist.clone().lerp(target, weight), rotation, lift: raised * weight };
}

export class Rig {
  private readonly bones: Record<string, Joint> = Object.create(null);
  private readonly faces: SkinnedMesh[];
  private bladeAxis?: Vector3;
  private released = 0;
  private wielder?: Fighter;

  constructor(skeleton: Skeleton, meshes: SkinnedMesh[]) {
    for (const bone of skeleton.bones) {
      this.bones[bone.name] = new Joint(bone, bone.parent instanceof Bone ? this.bones[bone.parent.name] : undefined);
    }
    this.faces = meshes.filter(mesh => !!mesh.morphTargetInfluences);
  }

  position(name: string): Readonly<Vector3> {
    return this.bones[name].position;
  }

  update(f: Fighter, partner?: Fighter) {
    const b = this.bones,
      p = f.form,
      pts = f.points;
    const local = (point: Vector3) =>
      point
        .clone()
        .sub(f.pos)
        .multiplyScalar(1 / f.scale);
    const size = f.broad ? 1.06 : 0.96;
    let weapon;
    if (f.drawn >= 0) {
      this.wielder = f;
      this.released = f.time;
      this.bladeAxis = heldBlade(f).axis;
      weapon = gripBlade(f, this.bladeAxis, 1, size);
    } else if (f.move === 'draw' && f.age < 0.18 && f.blades.length) {
      const axis = sockets[f.blades[0]].axis.clone().applyQuaternion(p.pelvis);
      weapon = gripBlade(f, axis, envelope(0, 0.17, f.age), size);
    } else if (this.wielder === f && this.bladeAxis && f.time >= this.released && f.time - this.released < 0.1) {
      // Let the empty hand unwind when the weapon leaves it.
      weapon = gripBlade(f, this.bladeAxis, 1 - envelope(0, 0.1, f.time - this.released), size);
    } else this.wielder = undefined;
    b.Pelvis.bone.position.copy(local(p.hip));
    b.Pelvis.absolute(p.pelvis);
    b.Spine.absolute(p.spine);
    b.Chest.absolute(p.chest);
    b.Neck.absolute(p.neck);
    b.Head.absolute(p.head);
    for (const [i, side] of sides.entries()) {
      const key = side === 1 ? 'R' : 'L';
      const boot = b['Boot' + key],
        foot = p.feet[i];
      reach(b['Thigh' + key], b['Calf' + key], boot, local(foot.point), foot.pole.clone());
      // Share the boot's facing around the long axis of the leg. Solving
      // only for the knee position twists the trouser seam on a half turn.
      for (const joint of [b['Thigh' + key], b['Calf' + key]]) {
        const from = vec(0, -1, 0).applyQuaternion(foot.rotation);
        const to = vec(0, -1, 0).applyQuaternion(joint.rotation);
        joint.absolute(new Quaternion().setFromUnitVectors(from, to).multiply(foot.rotation));
      }
      boot.absolute(foot.rotation);
      b['Toe' + key].local(foot.curl);

      const arm = b['Upper' + key],
        fore = b['Fore' + key],
        hand = b['Palm' + key];
      const clavicle = b['Shoulder' + key];
      const goal = local(pts.shoulders[i]).sub(b.Chest.position).applyQuaternion(b.Chest.rotation.clone().invert());
      clavicle.bone.position.copy(goal).sub(arm.bind);
      clavicle.local();
      const grip = p.hands[i];
      const grasp = side === 1 ? weapon : undefined;
      const palm = grasp?.rotation ?? grip.rotation;
      const pole = grip.pole.clone();
      if (grasp) {
        pole.lerp(vec(1, -0.114, 0.61).applyQuaternion(angles(0, f.yaw)), grasp.lift);
      }
      reach(arm, fore, hand, local(grasp?.wrist ?? pts.hands[i].wrist), pole);
      const lift = sleeve(arm, fore, hand, b.Chest, side);
      const axis = hand.bind.clone().normalize().applyQuaternion(fore.rotation);
      const relative = palm.clone().multiply(fore.rotation.clone().invert());
      const projection = relative.x * axis.x + relative.y * axis.y + relative.z * axis.z;
      const twist = Math.atan2(projection * Math.sign(relative.w), abs(relative.w));
      fore.absolute(new Quaternion().setFromAxisAngle(axis, 0.79 * twist).multiply(fore.rotation));
      hand.absolute(palm);
      b['Yoke' + key].absolute(clavicle.rotation.clone().slerp(arm.rotation, 0.49 + 0.51 * lift));
      b['Scale' + key].absolute(clavicle.rotation.clone().slerp(arm.rotation, 0.785 + 0.215 * lift));
      b['Elbow' + key].absolute(arm.rotation.clone().slerp(fore.rotation, 0.5));
      b['Cuff' + key].absolute(fore.rotation.clone().slerp(hand.rotation, 0.5));
      knuckles(b, side, key, grip.curl, size);
      b['Skirt' + key].local(-0.041 - 0.093 * foot.curl, side * 0.02, 0);
    }
    const t = f.time + f.id * 0.81;
    const drag = clamp(f.vel.length() * 0.33);
    for (let j = 0; j < 5; j++)
      b['Tail' + j].local(
        -0.067 * drag + 0.023 * sin(3 * t - j),
        0,
        0.02 * sin(t * 3) + drag * 0.07 * sin(f.cycle - j * 0.7)
      );
    for (let j = 0; j < 4; j++) b['Scarf' + j].local(-0.11 * drag, 0.034 * cos(t * 4 - j), 0.064 * sin(t * 4 - j));
    // Stagger the first blink and vary the interval without resetting the
    // lids when changing stance. A second, quicker blink follows every third.
    const rhythm = f.time + 0.28 * sin(0.86 * t) + 0.41 * cos(0.53 * t);
    const phase = (rhythm + (f.id * 1.61) % 2.18 + 10.95) % 10.95;
    const close = (age: number) => envelope(0, 0.063, age) * (1 - envelope(0.078, 0.198, age));
    const blink = max(
      close(phase - 3.85),
      close(phase - 6.52),
      close(phase - 10.15),
      0.83 * close(phase - 10.48)
    );
    const flinch = max(0.63 * p.strain, 0.91 * envelope(0, 0.158, f.impact));
    const portrait = f.mode === 'view' ? postures[cadets[f.id].base] : null;
    const lids = squint(f.id) ?? portrait?.squint ?? 0.045;
    const aim = gaze(f, partner);
    for (const mesh of this.faces) {
      const keys = mesh.morphTargetDictionary!,
        weights = mesh.morphTargetInfluences!;
      const morph = (key: string, amount: number) => {
        if (keys[key] != null) weights[keys[key]] = amount;
      };
      morph('Blink', max(blink, lids, flinch));
      morph('Portrait', portrait ? 1 : 0);
      morph('Glance', aim.glance);
      morph('Look', aim.look);
      const breathing = (0.14 + p.breath * 0.8) * (0.68 + 0.32 * cos(t * (2.86 + 1.33 * p.breath)));
      morph('Breathe', max(breathing, p.speech ?? 0));
      morph('Smile', f.id > 10 ? 0 : portrait?.smile ?? 0);
    }
  }
}
