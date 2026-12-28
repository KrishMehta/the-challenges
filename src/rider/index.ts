import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

import { dressHair } from './hair';
import { cornea, skin, trainingKit } from './surface';
import { createTailoring } from './proportions';
import { presets } from './pose';
import { bindings, refit } from './rivals';
import { Rig } from './rig';
import { cadets, type Fighter } from '../game/fighters';
import { v } from '../game/frame';
import { beltHilt, heldBlade, sockets } from '../game/weapons';
import { dagger, seatSheath, sheath, turnBlade } from './steel';
import { shadowOnly } from '../world/contact';

const library = new Map<string, Promise<THREE.Group>>();
const textures = new Map<string, THREE.Texture>();
// GLTF geometry can be shared by an onlooker and a fighter. On the
// last release, let Three free the buffers and its hidden morph data textures.
// Keep the parsed assets for instant re-selection without another download.
type HeadResource = THREE.Texture | THREE.BufferGeometry;
const resident = new Map<HeadResource, number>();

function useHead(head: THREE.Group) {
  const items = new Set<HeadResource>();
  head.traverse(part => {
    if (!(part instanceof THREE.SkinnedMesh)) return;
    items.add(part.geometry);
    if (part.name === 'Face' || part.name === 'Eyes') {
      const { map } = part.material as THREE.MeshStandardMaterial;
      if (map) items.add(map);
    }
  });
  for (const item of items) resident.set(item, (resident.get(item) ?? 0) + 1);
  return () => {
    for (const item of items) {
      const refs = resident.get(item)!;
      if (refs > 1) resident.set(item, refs - 1);
      else {
        resident.delete(item);
        item.dispose();
      }
    }
    items.clear();
  };
}

// Heads and uniform cuts share external maps. Coalesce concurrent fetches
// and bitmap decodes before GLTFLoader makes separate material instances.
THREE.Cache.enabled = true;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const path = import.meta.env.BASE_URL + 'rider/';

function asset(name: string): Promise<THREE.Group> {
  let promise = library.get(name);
  if (!promise) {
    const url = path + name + '.glb';
    promise = loader
      .loadAsync(url)
      .finally(() => THREE.Cache.remove('file:' + url))
      .then(({ scene }) => {
        const costume = name.startsWith('uniform-');
        scene.traverse(node => {
          if (!(node instanceof THREE.SkinnedMesh)) return;
          const material = node.material as THREE.MeshStandardMaterial;
          // GLTFLoader can resolve a scene after a failed image request. Both
          // detail levels need these maps, so reject before caching a bare mesh.
          const needsNormal = costume || node.name === 'Face' || node.name === 'Hair';
          if (
            !material.map ||
            (needsNormal && !material.normalMap) ||
            (costume && (!material.roughnessMap || !material.metalnessMap))
          ) {
            throw new Error('Missing rider texture for ' + name + '/' + node.name);
          }
          if (costume) material.map.colorSpace = THREE.NoColorSpace;
          // The two cuts use one atlas and all portraits share several
          // charts. GLTFLoader's cache ends at each file, so intern these
          // textures across files before the renderer allocates GPU storage.
          for (const channel of ['map', 'normalMap', 'roughnessMap', 'metalnessMap'] as const) {
            const texture = material[channel];
            if (!texture?.name) continue;
            const key = texture.name + '|' + texture.colorSpace;
            const shared = textures.get(key);
            if (shared) material[channel] = shared;
            else textures.set(key, texture);
          }
          if (node.name === 'Hair') dressHair(material);
          if (node.name === 'Eyes') cornea(material);
          if (node.name === 'Brow' || node.name === 'Lashes') {
            material.alphaTest = 0.025;
            material.transparent = true;
            material.depthWrite = false;
            material.forceSinglePass = true;
            material.opacity = node.name === 'Brow' ? 0.93 : 0.82;
          }
          if (material.map) material.map.anisotropy = 4;
          if (material.normalMap) material.normalMap.anisotropy = 2;
          material.shadowSide = THREE.FrontSide;
        });
        return scene;
      })
      .catch(error => {
        library.delete(name);
        throw error;
      });
    library.set(name, promise);
  }
  return promise;
}

export function riderAssets(id: number, background = false, light = false) {
  const { base } = cadets[id];
  return Promise.all([
    asset('uniform-' + presets[base].body + (background || light ? '-low' : '')),
    asset('head-' + base + (background ? '-low' : ''))
  ]);
}

export async function loadFighter(id: number, background = false, light = false) {
  const { base, name } = cadets[id];
  const [uniform, head] = await riderAssets(id, background, light);
  const release = useHead(head);
  const group = clone(uniform) as THREE.Group;
  group.name = name;
  const tailoring = createTailoring(base);
  const skeleton = (group.getObjectByName('Uniform') as THREE.SkinnedMesh).skeleton;
  for (const child of [...group.children])
    if (child.name.startsWith('Kit') && child.name !== 'Kit' + base) child.removeFromParent();
  const unique: THREE.SkinnedMesh[] = [];
  head.traverse(node => {
    if (!(node instanceof THREE.SkinnedMesh)) return;
    const mesh = node.clone();
    if (id > 10) {
      refit(mesh, id);
      unique.push(mesh);
    }
    mesh.bind(skeleton, node.bindMatrix);
    group.add(mesh);
  });
  const parts: THREE.SkinnedMesh[] = [];
  // Mirror matches may share geometry and textures. Each active kit and
  // face needs its own uniform for sweat and marks from the floor.
  const wear = new THREE.Vector3();
  const surfaces: THREE.MeshStandardMaterial[] = [];
  group.traverse(part => {
    if (!(part instanceof THREE.SkinnedMesh)) return;
    if (part.skeleton !== skeleton) part.bind(skeleton, part.bindMatrix);
    part.geometry = tailoring.fit(part);
    const face = part.name === 'Face';
    if (face || part.name === 'Uniform' || part.name.startsWith('Kit')) {
      const surface = (part.material as THREE.MeshStandardMaterial).clone();
      if (face) skin(surface, wear);
      else trainingKit(surface, wear);
      part.material = surface;
      surfaces.push(surface);
    }
    if (id > 10 && part.name.startsWith('Kit')) bindings(part.geometry, id);
    part.castShadow = !background && !['Eyes', 'Brow', 'Lashes'].includes(part.name);
    part.receiveShadow = true;
    part.boundingSphere = new THREE.Sphere(v(0, 0.93, 0), 2.45);
    parts.push(part);
  });
  const rig = new Rig(skeleton, parts);
  const blades = Array.from({ length: 3 }, dagger);
  const holders = sockets.map((_, slot) => sheath(slot));
  group.add(...blades, ...holders);
  const hide = parts.filter(part => ['Hair', 'Brow', 'Lashes', 'Eyes', 'Face'].includes(part.name));
  let disposed = false;
  return {
    group,
    id,
    rig,
    background,
    light,
    showHead(on: boolean) {
      for (const node of hide) node.layers.set(on ? 0 : shadowOnly);
    },
    update(f: Fighter, partner?: Fighter) {
      group.position.copy(f.pos);
      group.scale.setScalar(f.scale);
      wear.set(f.heat, f.chalk, f.scuff);
      rig.update(f, partner);
      for (const [i, blade] of blades.entries()) {
        const scabbard = holders[i],
          slot = sockets[i];
        scabbard.visible = i < f.capacity;
        if (scabbard.visible) {
          scabbard.position
            .copy(slot.point)
            .applyQuaternion(f.form.pelvis)
            .addScaledVector(f.form.hip, 1 / f.scale)
            .addScaledVector(f.pos, -1 / f.scale);
          seatSheath(scabbard.quaternion, i, f);
          scabbard.scale.setScalar(1 / f.scale);
        }
        blade.visible = f.blades.includes(i);
        if (!blade.visible) continue;
        blade.scale.setScalar(1 / f.scale);
        if (i === f.drawn) {
          const { base, axis } = heldBlade(f);
          blade.position
            .copy(base)
            .sub(f.pos)
            .multiplyScalar(1 / f.scale);
          turnBlade(blade.quaternion, axis, scabbard.quaternion, f.move === 'draw' ? f.age : 1, f.yaw);
        } else {
          if (f.beltPull && i === f.blades[0]) {
            blade.position
              .copy(beltHilt(f, i))
              .sub(f.pos)
              .multiplyScalar(1 / f.scale);
          } else blade.position.copy(scabbard.position);
          blade.quaternion.copy(scabbard.quaternion);
        }
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      skeleton.dispose();
      tailoring.dispose();
      for (const surface of surfaces) surface.dispose();
      for (const part of unique) part.geometry.dispose();
      release();
      group.clear();
    }
  };
}
export type Model = Awaited<ReturnType<typeof loadFighter>>;
