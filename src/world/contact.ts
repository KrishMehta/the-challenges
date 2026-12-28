import * as T from 'three';

import type { Fighter } from '../game/fighters';
import type { Flying } from '../game/duel';
import { clamp, ground, v } from '../game/frame';
import { bladeLength } from '../game/weapons';
import type { Model } from '../rider';

// The first-person camera is inside the head. The sun still sees it.
export const shadowOnly = 1;

// The sun casts a long shadow. These much shorter shadows represent skylight
// blocked by the actual posed limbs, even when the fighter is out of the sun.
// Each segment projects one soft capsule. Gather the whole mat into one draw.
export function contactShadows() {
  const capacity = 7 * 24 + 6;
  const profile = new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
  profile.setUsage(T.DynamicDrawUsage);
  const plane = new T.PlaneGeometry(2, 2, 6, 6).rotateX(-Math.PI / 2);
  plane.setAttribute('profile', profile);
  const landing = { value: 0 };
  const material = new T.ShaderMaterial({
    uniforms: { landing },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec2 profile;
      uniform float landing;
      varying vec2 shape;
      varying vec2 local;
      void main() {
        shape = profile;
        local = position.xz;
        vec4 p = instanceMatrix * vec4(position,1.);
        // Step down to the deck immediately after the binding of mat XI.
        float edge = max(abs(p.x),abs(p.z));
        p.y = .0024 - (1.-landing)*.045*smoothstep(4.195,4.237,edge);
        p.z += landing*4.;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 shape;
      varying vec2 local;
      void main() {
        vec2 d = vec2(local.x, max(0.,abs(local.y)-shape.y)/(1.-shape.y));
        float w = clamp(1.-dot(d,d),0.,1.);
        float a = shape.x*w*w*w;
        #ifdef TONE_MAPPING
          // Direct-to-display blending takes place after the transfer curve.
          a = 1.-sqrt(1.-a);
        #endif
        gl_FragColor = vec4(0.,0.,0.,a);
      }`
  });
  const mesh = new T.InstancedMesh(plane, material, capacity);
  mesh.name = 'Indirect shadows of riders and fallen blades';
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  const frame = new T.Matrix4();
  const size = v();
  const heel = v(),
    toe = v(),
    knee = v(),
    joint = v(),
    pad = v();
  let count = 0;

  function capsule(a: T.Vector3, b: T.Vector3, radius: number, strength: number) {
    if (strength < 0.009) return;
    const x = b.x - a.x,
      z = b.z - a.z;
    const half = 0.5 * Math.hypot(x, z);
    frame.makeRotationY(Math.atan2(x, z));
    frame.scale(size.set(radius, 1, radius + half));
    frame.setPosition(a.x + x * 0.5, 0, a.z + z * 0.5);
    mesh.setMatrixAt(count, frame);
    profile.setXY(count++, strength, half / (radius + half));
  }

  function start(outside: boolean) {
    count = 0;
    landing.value = outside ? 1 : 0;
  }
  function height(p: T.Vector3) {
    return landing.value ? p.y : p.y - ground(p);
  }

  function rider(f: Fighter, model: Model) {
    const { hip, head, sternum, shoulders, hands } = f.points;
    const scale = f.scale;
    const pelvis = clamp((height(hip) / scale - 0.135) / 0.74);
    capsule(hip, hip, (0.64 + 0.28 * pelvis) * scale, 0.56 - 0.29 * pelvis);
    if (pelvis < 0.95) {
      const trunk = clamp(1 - (height(sternum) / scale - 0.15) * 1.6);
      capsule(hip, sternum, 0.39 * scale, 0.69 * trunk);
      capsule(shoulders[0], shoulders[1], 0.28 * scale, 0.61 * trunk);
      capsule(head, head, 0.235 * scale, 0.82 * clamp(1 - (height(head) / scale - 0.1) * 2.9));
    }

    // Use the solved knees and heels. IK limits can leave the requested
    // end-effector just beyond the actual location of the boot in a scramble.
    for (let i = 0; i < 2; i++) {
      const side = i ? 'R' : 'L';
      const foot = f.form.feet[i];
      joint
        .copy(model.rig.position('Boot' + side))
        .multiplyScalar(scale)
        .add(f.pos);
      heel.set(0, -0.083, 0.019).applyQuaternion(foot.rotation).multiplyScalar(scale).add(joint);
      toe.set(0, -0.08, -0.141).applyQuaternion(foot.rotation).multiplyScalar(scale).add(joint);
      const h = clamp(Math.min(height(heel), height(toe)) / scale, 0, 0.46);
      capsule(heel, toe, (0.259 + h * 0.68) * scale, 0.53 * clamp(1 - h * 2.8));
      pad.copy(heel).lerp(toe, 0.5);
      for (const end of [heel, toe]) {
        const lift = Math.max(0, height(end) / scale);
        capsule(end, pad, (0.122 + 0.7 * lift) * scale, 0.91 / (1 + 48 * lift));
      }
      knee
        .copy(model.rig.position('Calf' + side))
        .multiplyScalar(scale)
        .add(f.pos);
      const low = clamp(1 - (height(knee) / scale - 0.092) * 3.1);
      capsule(knee, knee, 0.253 * scale, 0.71 * low);
      if (pelvis < 0.95) {
        capsule(knee, joint, 0.21 * scale, 0.55 * low);
        capsule(hip, knee, 0.272 * scale, 0.48 * low * (1 - pelvis));
        joint
          .copy(model.rig.position('Fore' + side))
          .multiplyScalar(scale)
          .add(f.pos);
        const fist = hands[i].fist;
        capsule(joint, fist, 0.17 * scale, 0.61 * clamp(1.3 - (height(joint) + height(fist)) * 2.4));
        capsule(fist, fist, 0.14 * scale, 0.75 * clamp(1.35 - height(fist) * 5));
      }
    }
  }

  function finish(loose?: Flying[]) {
    for (const blade of loose ?? []) {
      const lift = Math.max(0, height(blade.p) - 0.02);
      heel.copy(blade.p).addScaledVector(blade.axis, -0.079);
      toe.copy(blade.p).addScaledVector(blade.axis, bladeLength - 0.016);
      capsule(heel, toe, 0.063 + lift * 0.45, 0.75 * clamp(1 - lift * 4.1));
    }
    mesh.count = count;
    profile.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, start, rider, finish };
}
