import { type PerspectiveCamera, Quaternion, type Vector3 } from 'three';

import type { Duel } from '../game/duel';
import { v } from '../game/frame';
import { heldBlade } from '../game/weapons';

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
