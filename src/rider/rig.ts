import { Bone, Euler, Quaternion, Vector3, type Skeleton, type SkinnedMesh } from 'three';

import { clamp, mix, ease as envelope, q as angles, sides, v as vec } from '../game/frame';
import { type Fighter, cadets } from '../game/fighters';
import { postures } from './posture';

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

export class Rig {
  private readonly bones: Record<string, Joint> = Object.create(null);
  private readonly faces: SkinnedMesh[];

  constructor(skeleton: Skeleton, meshes: SkinnedMesh[]) {
    for (const bone of skeleton.bones) {
      this.bones[bone.name] = new Joint(bone, bone.parent instanceof Bone ? this.bones[bone.parent.name] : undefined);
    }
    this.faces = meshes.filter(mesh => !!mesh.morphTargetInfluences);
  }

  position(name: string): Readonly<Vector3> {
    return this.bones[name].position;
  }

  update(f: Fighter) {
    const b = this.bones,
      p = f.form,
      pts = f.points;
    const local = (point: Vector3) =>
      point
        .clone()
        .sub(f.pos)
        .multiplyScalar(1 / f.scale);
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
      reach(arm, fore, hand, local(pts.hands[i].wrist), grip.pole.clone());
      const lift = sleeve(arm, fore, hand, b.Chest, side);
      const axis = hand.bind.clone().normalize().applyQuaternion(fore.rotation);
      const relative = grip.rotation.clone().multiply(fore.rotation.clone().invert());
      const projection = relative.x * axis.x + relative.y * axis.y + relative.z * axis.z;
      const twist = Math.atan2(projection * Math.sign(relative.w), abs(relative.w));
      fore.absolute(new Quaternion().setFromAxisAngle(axis, 0.79 * twist).multiply(fore.rotation));
      hand.absolute(grip.rotation);
      b['Yoke' + key].absolute(clavicle.rotation.clone().slerp(arm.rotation, 0.49 + 0.51 * lift));
      b['Scale' + key].absolute(clavicle.rotation.clone().slerp(arm.rotation, 0.785 + 0.215 * lift));
      b['Elbow' + key].absolute(arm.rotation.clone().slerp(fore.rotation, 0.5));
      b['Cuff' + key].absolute(fore.rotation.clone().slerp(hand.rotation, 0.5));
      const curl = grip.curl;
      b['Fingers' + key].local(0.02, 0, -0.97 * side * curl);
      b['Tips' + key].local(0, 0, -1.22 * side * curl);
      b['Thumb' + key].local(-0.1 * curl, side * 0.55 * curl, -side * 1.08 * curl);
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
    const blinkTime = (t * 0.94 + 0.11 * sin(t * 0.75)) % 3.63;
    const blink = envelope(1.17, 1.24, blinkTime) * (1 - envelope(1.25, 1.39, blinkTime));
    const portrait = f.mode === 'view' ? postures[cadets[f.id].base] : null;
    for (const mesh of this.faces) {
      const keys = mesh.morphTargetDictionary!,
        weights = mesh.morphTargetInfluences!;
      const morph = (key: string, amount: number) => {
        if (keys[key] != null) weights[keys[key]] = amount;
      };
      morph('Blink', max(blink, portrait?.squint ?? 0.045 + 0.56 * p.strain));
      morph('Portrait', portrait ? 1 : 0);
      morph('Glance', 0.105 * Math.tanh(sin(t * 1.7) * 5));
      morph('Look', 0.08 * sin(t * 0.77));
      morph('Breathe', (0.14 + p.breath * 0.8) * (0.68 + 0.32 * cos(t * (2.86 + 1.33 * p.breath))));
      morph('Smile', portrait?.smile ?? 0);
    }
  }
}
