// Adapted from The Gauntlet. Code © 2026 Krish Mehta (MIT). Asset credits in ASCENT.md.
import * as T from 'three';

import { academy } from './ascent/academy';
import { asset, sampler, sky } from './ascent/atmosphere';
import { createCliff } from './ascent/cliff';
import { Braziers } from './ascent/fire';
import { loadKit, V } from './ascent/kit';
import { Launch } from './ascent/launch';
import { clamp, ease, mix } from './ascent/layout';
import { compactSky, lightVector } from './ascent/light';
import { alpineRange } from './ascent/range';
import { valley } from './ascent/valley';
import { weather } from './ascent/weather';

/** A five metre approach. The squad widens out near the edge of the court. */
export function approach(progress: number, side = 0) {
  const t = clamp(progress);
  const open = ease((t - 0.12) / 0.8);
  if (!side) return V(0, 0, 6.5 - 5 * t);
  const z = mix(side < 0 ? 4.8 : 5.15, 2.91, t * (2 - t));
  return V(side * mix(1.25, 2.08, open), 0, z);
}

// The shot turns from the lit academy to the first obstacle. Its last
// frame shares The Gauntlet's regular starting shoulder, pitch and lens.
function frame(camera: T.PerspectiveCamera, progress: number, reduced: boolean) {
  const t = clamp(progress);
  const pan = reduced ? 1 : ease((t - 0.025) / 0.905);
  const lift = reduced ? 1 : ease(t);
  const yaw = -0.42 * (1 - pan);
  const pitch = mix(0.185, 0.42, lift);
  const shoulder = mix(0.94, 0.18, pan) * clamp(camera.aspect / 1.46, 0.28, 1);
  const aspect = camera.aspect;
  const scale = clamp(1.6 - aspect, 0, 0.64);
  const length = mix(3.91, 4.27, lift) + scale * 1.27;
  const x = Math.sin(yaw),
    z = Math.cos(yaw);
  const height = mix(1.15, 1.21, lift);
  const distance = Math.cos(pitch) * length;
  camera.position.set(
    shoulder * z + distance * x,
    height + Math.sin(pitch) * length,
    6.5 - 5 * t - shoulder * x + distance * z
  );
  camera.rotation.set(-pitch + 0.122 * (length / 4.24), yaw, 0, 'YXZ');
  if (camera.view?.enabled) camera.clearViewOffset();
  camera.zoom = 1;
  camera.filmOffset = 0;
  camera.near = 0.066;
  camera.far = 6400;
  camera.fov = mix(52, 56.5, lift) + scale * 8;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

const tier = (quality: number) => Math.round(clamp(quality, 0, 2));

/** Standalone exterior. No climbing rules or character assets are loaded here. */
export async function createAscent(quality = 1) {
  const scene = new T.Scene();
  const backdrop = new T.Group();
  backdrop.name = 'The heights';
  const q = tier(quality);
  const weatherTime = { value: 0 };
  const repeat = (name: string) =>
    sampler.loadAsync(asset(name)).then(texture => {
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
      return texture;
    });
  const noise = repeat('flow.webp');
  const stone = repeat('cliff.webp');
  const [kit, clouds, range, flow, cliff, land, castle] = await Promise.all([
    loadKit(q === 0 ? 2 : 6, weatherTime),
    sampler.loadAsync(asset('cirrus-low.webp')),
    alpineRange(weatherTime, q, stone),
    noise,
    stone,
    valley(weatherTime, noise, stone, q),
    academy(weatherTime, q)
  ]);
  backdrop.add(
    sky(weatherTime, clouds, flow),
    ...range.meshes,
    land.group,
    weather(weatherTime, flow, castle.chimneys),
    castle.group
  );
  scene.add(backdrop);
  scene.background = new T.Color(0xacc0c6);
  scene.fog = new T.FogExp2(0xb0c2ca, 0.0013);
  scene.environment = compactSky();
  scene.environmentIntensity = (0.52 * 255) / 112;
  const hemi = new T.HemisphereLight(0xb6d8ff, 0x997a68, 1.38);
  const sun = new T.DirectionalLight(0xffcf8d, 6.76);
  const rim = new T.DirectionalLight(0xc7e8ff, 0.85);
  rim.position.set(-0.7, 0.5, 1);
  sun.target.position.set(0, 0.6, 1.5);
  sun.position.copy(sun.target.position).addScaledVector(lightVector, 56);
  sun.target.updateMatrixWorld();
  sun.castShadow = true;
  const shadow = sun.shadow;
  Object.assign(shadow.camera, { left: -9, right: 9, bottom: -9, top: 9, near: 25, far: 85 });
  shadow.camera.updateProjectionMatrix();
  shadow.normalBias = 0.006;
  shadow.bias = -0.00009;
  shadow.radius = 1.55;
  scene.add(sun, sun.target, rim, hemi);
  const launch = new Launch(kit, scene);
  const flames = new Braziers(scene, flow, launch.braziers);
  createCliff(kit, scene, q === 0);

  const frustum = new T.Frustum(),
    vp = new T.Matrix4();
  const chunks: T.Mesh[] = [];
  for (const group of [land.group, castle.group]) {
    group.traverse(m => {
      if (m instanceof T.Mesh && m.frustumCulled && !m.material.transparent) chunks.push(m);
    });
  }
  let level = -1;
  let lastTime = 0;
  function setQuality(q: number) {
    if (q === level) return;
    level = q;
    kit.quality.value = q;
    const size = [768, 1280, 2048][q];
    if (shadow.mapSize.x !== size) {
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.set(size, size);
    }
    range.setQuality(q);
    land.setQuality(q);
    castle.setQuality(q);
  }
  setQuality(q);
  const own = [...scene.children];
  return {
    scene,
    update(
      _dt: number,
      time: number,
      camera: T.PerspectiveCamera,
      progress: number,
      quality: number,
      reduced: boolean
    ) {
      setQuality(tier(quality));
      frame(camera, progress, reduced);
      // Changing the motion preference slows the wind and the mill
      // without jumping to another point in their animation.
      const elapsed = time >= lastTime ? time - lastTime : time;
      if (time < lastTime) weatherTime.value = 0;
      const clock = weatherTime.value + elapsed * (reduced ? 0.46 : 1);
      lastTime = time;
      launch.update(clock, camera, sun);
      flames.update(camera, clock, level);
      weatherTime.value = clock;
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      range.clip(frustum);
      for (const mesh of chunks) {
        const g = mesh.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        mesh.visible = !g.boundingBox!.isEmpty() && frustum.intersectsBox(g.boundingBox!);
      }
    },
    dispose() {
      // The caller owns the squad. Leave their shared skeletons and maps alone.
      range.dispose();
      land.dispose();
      castle.dispose();
      clouds.dispose();
      cliff.dispose();
      flow.dispose();
      kit.height.dispose();
      kit.grassDepth.dispose();
      sun.dispose();
      scene.environment?.dispose();
      const materials = new Set<T.Material>(Object.values(kit.mat));
      const textures = new Set<T.Texture>();
      for (const part of own) {
        part.traverse(node => {
          if (node instanceof T.Mesh) {
            node.geometry.dispose();
            materials.add(node.material);
          }
        });
        part.removeFromParent();
      }
      for (const mat of materials) {
        if (mat instanceof T.MeshStandardMaterial) {
          if (mat.map) textures.add(mat.map);
          if (mat.normalMap) textures.add(mat.normalMap);
        }
        mat.dispose();
      }
      for (const texture of textures) texture.dispose();
    }
  };
}
