import { type PerspectiveCamera, Quaternion, type Vector3 } from 'three';

import type { Duel } from '../game/duel';
import { v } from '../game/frame';
import { heldBlade } from '../game/weapons';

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
