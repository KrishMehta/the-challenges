import { type PerspectiveCamera, Quaternion, type Vector3 } from 'three';

import type { Duel } from '../game/duel';
import { clamp, ease, front, mix, q, v } from '../game/frame';
import { heldBlade } from '../game/weapons';

// Pivot about the player. Turning about the distant centre of the mat
// can move the nearer rider outside the frame during a sidestep.
export function arrivalCamera(
  camera: PerspectiveCamera,
  player: Vector3,
  volunteer: number | undefined,
  orbit = 0,
  lift = 0
) {
  const { x, z } = player;
  let aim: Vector3, angle: number, distance: number, height: number;
  const spread = clamp(1.6 / camera.aspect, 0.92, 1.6);
  if (volunteer !== undefined) {
    // Look over the other shoulder as the volunteer steps out.
    aim = v(mix(-0.644, 0.29, volunteer) + x * 0.38, 1.112, -1.079);
    const side = x - 0.837 + clamp(x, 0, 2.41) * 0.35 + 0.58 * ease(0.74, 2.41, x) * ease(2.76, 1.124, z);
    distance = z + 2.33 - aim.z;
    angle = Math.atan2(side - aim.x, distance);
    height = 1.913 + 0.067 * Math.max(0, z - 2);
    const margin = ease(0.69, 2.37, Math.abs(x));
    camera.fov = clamp(34.38 * spread - 1.677 * volunteer + 4 * margin, 30, 67);
  } else {
    const stepAcross = x + 0.34;
    aim = v(0.11 + 0.5 * stepAcross, 0.985, Math.min(1.014, z - 1.32));
    distance = z + 2.422 - aim.z;
    angle = 0.084 + Math.atan2(stepAcross * 0.81, distance);
    height = 2.154 + Math.max(0, z - 2) * 0.214;
    camera.fov = 49 + 9 * ease(1.45, 1, camera.aspect);
  }
  const turn = orbit * 0.31;
  aim.sub(player).applyQuaternion(q(0, turn)).add(player);
  camera.position.copy(aim).addScaledVector(front(angle + turn), -distance);
  camera.position.y = height + lift * 0.41;
  aim.y -= distance * lift * (volunteer === undefined ? 0.052 : 0.122);
  camera.lookAt(aim);
}

// Keep an anatomical address across frames. Each solve replaces the actual
// vectors, including when seeking backwards across a grip or a weapon loss.
const features = ['head', 'left hand', 'right hand', 'left foot', 'right foot', 'chest', 'belt'] as const;
export type Subject = { rider: 'you' | 'rival'; part: (typeof features)[number] };

export function target(d: Duel, subject: Subject) {
  const f = d[subject.rider];
  switch (subject.part) {
    case 'head':
      return f.points.head;
    case 'left hand':
      return f.points.hands[0].fist;
    case 'right hand':
      return f.points.hands[1].fist;
    case 'left foot':
      return f.form.feet[0].point;
    case 'right foot':
      return f.form.feet[1].point;
    case 'belt':
      return f.points.hip;
    case 'chest':
      return f.points.sternum;
  }
}

const subjects = (['you', 'rival'] as const).flatMap(rider => features.map(part => ({ rider, part })));
export function nextSubject(previous?: Subject): Subject | undefined {
  return subjects[1 + subjects.findIndex(s => s.rider === previous?.rider && s.part === previous?.part)];
}

// A tap can land on an armoured sleeve or on the sole just below a boot.
// Use the projected size of a palm, with a small minimum for touch screens.
export function pickSubject(camera: PerspectiveCamera, duel: Duel, x: number, y: number, height: number) {
  let nearest: Subject | undefined;
  let best = Infinity;
  for (const subject of subjects) {
    const p = target(duel, subject).clone().applyMatrix4(camera.matrixWorldInverse);
    const depth = -p.z;
    if (depth <= camera.near) continue;
    const radius = Math.max(
      23 / height,
      ((subject.part === 'belt' || subject.part === 'chest' ? 0.09 : 0.066) * camera.projectionMatrix.elements[5]) /
        depth
    );
    p.applyMatrix4(camera.projectionMatrix);
    const distance = Math.hypot((p.x * 0.5 + 0.5 - x) * camera.aspect, 0.5 - p.y * 0.5 - y);
    if (distance > radius) continue;
    const score = distance + depth * 0.008;
    if (score < best) {
      best = score;
      nearest = subject;
    }
  }
  return nearest;
}

const view = new Quaternion();
const relative = v(),
  toe = v();

// Measure the extra distance needed to fit the live pose in the view.
// The centres of two bodies are a poor proxy for the heels on a long
// step, and worse still when the two riders separate after a pin.
export function clearance(camera: PerspectiveCamera, duel: Duel, width = 1, height = 1) {
  view.copy(camera.quaternion).invert();
  const slope = Math.tan((camera.fov * Math.PI) / 360);
  const x = 1 / (slope * camera.aspect * 0.938 * width);
  const y = 1 / (slope * 0.945 * height);
  let back = 0;
  function include(point: Vector3, radius: number) {
    const p = relative.subVectors(point, camera.position).applyQuaternion(view);
    back = Math.max(back, p.z + Math.max(x * (Math.abs(p.x) + radius), y * (Math.abs(p.y) + radius)));
  }
  for (const f of [duel.you, duel.rival]) {
    include(f.points.head, 0.162 * f.scale);
    for (const { fist } of f.points.hands) include(fist, 0.084 * f.scale);
    if (f.drawn >= 0) include(heldBlade(f).tip, 0.032);
    for (const foot of f.form.feet) {
      include(foot.point, 0.086 * f.scale);
      toe.set(0, -0.057, -0.151).applyQuaternion(foot.rotation).multiplyScalar(f.scale).add(foot.point);
      include(toe, 0.031 * f.scale);
    }
  }
  return back;
}
