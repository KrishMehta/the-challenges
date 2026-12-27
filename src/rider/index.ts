import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

import { dressHair } from './hair';
import { cornea, skin, trainingKit } from './surface';
import { createTailoring } from './proportions';
import { presets } from './pose';
import { Rig } from './rig';
import { cadets, type Fighter } from '../game/fighters';
import { v } from '../game/frame';
import { beltHilt, heldBlade, sockets } from '../game/weapons';
import { dagger, sheath } from './steel';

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

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const path = import.meta.env.BASE_URL + 'rider/';

function asset(name: string): Promise<THREE.Group> {
  let promise = library.get(name);
  if (!promise) {
    promise = loader
      .loadAsync(path + name + '.glb')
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
          if (node.name === 'Uniform' || node.name.startsWith('Kit')) trainingKit(material);
          if (node.name === 'Hair') dressHair(material);
          if (node.name === 'Face') skin(material);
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

// Four original cadets use refitted features and dyes on the supplied topology.
// Keep their geometry independent from the selectable portraits.
function refit(node: THREE.SkinnedMesh, id: number) {
  const [jaw, height, brow, crown] = [
    [1.124, 0.945, 1.06, 0x5b3220],
    [0.947, 1.039, 0.954, 0xa94c37],
    [1.096, 1.013, 0.961, 0x644132],
    [0.926, 1.073, 1.036, 0x865644]
  ][id - 11];
  const geo = node.geometry.clone(),
    p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.smoothstep(p.getY(i), 1.474, 1.571);
    const scale = THREE.MathUtils.lerp(jaw, brow, THREE.MathUtils.smoothstep(p.getY(i), 1.56, 1.656));
    const z = p.getZ(i);
    p.setXYZ(
      i,
      p.getX(i) * (1 + t * (scale - 1)),
      p.getY(i) + (p.getY(i) - 1.599) * (height - 1) * t,
      z + (0.98 - scale) * t * z
    );
  }
  node.geometry = geo;
  if (node.name === 'Hair' || node.name === 'Brow' || node.name === 'Face') {
    const mat = (node.material as THREE.MeshStandardMaterial).clone();
    if (node.name === 'Face') {
      mat.color.multiply(new THREE.Color(id === 11 ? 0xe2b49c : 0xf4decf));
      skin(mat);
    } else {
      mat.color.multiply(new THREE.Color(crown).multiplyScalar(id === 11 ? 1.25 : 3.13));
      if (node.name === 'Hair') dressHair(mat);
    }
    node.material = mat;
  }
}

export async function loadFighter(id: number, background = false, light = false) {
  const { base, name } = cadets[id];
  const [uniform, head] = await Promise.all([
    asset('uniform-' + presets[base].body + (background || light ? '-low' : '')),
    asset('head-' + base + (background ? '-low' : ''))
  ]);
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
  group.traverse(part => {
    if (!(part instanceof THREE.SkinnedMesh)) return;
    if (part.skeleton !== skeleton) part.bind(skeleton, part.bindMatrix);
    part.geometry = tailoring.fit(part);
    part.castShadow = !background && !['Eyes', 'Brow', 'Lashes'].includes(part.name);
    part.receiveShadow = true;
    part.boundingSphere = new THREE.Sphere(v(0, 0.93, 0), 2.45);
    parts.push(part);
  });
  const rig = new Rig(skeleton, parts);
  const blades = Array.from({ length: 3 }, dagger);
  const holders = Array.from({ length: 3 }, sheath);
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
      for (const node of hide) node.visible = on;
    },
    update(f: Fighter) {
      group.position.copy(f.pos);
      group.scale.setScalar(f.scale);
      rig.update(f);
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
          scabbard.quaternion.copy(f.form.pelvis).multiply(slot.rotation);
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
          blade.quaternion.setFromUnitVectors(v(0, 1, 0), axis);
        } else {
          if (f.beltPull && i === f.blades[0]) {
            blade.position.copy(beltHilt(f, i)).sub(f.pos).multiplyScalar(1 / f.scale);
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
      for (const part of unique) {
        part.geometry.dispose();
        if (['Face', 'Hair', 'Brow'].includes(part.name)) (part.material as THREE.Material).dispose();
      }
      release();
      group.clear();
    }
  };
}
export type Model = Awaited<ReturnType<typeof loadFighter>>;
