import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Uint16BufferAttribute,
  type Texture
} from 'three';

import { asset, atmosphere, distantVertex, finish, readBinary, sampler } from './atmosphere';

const columns = 257,
  rows = 129,
  // Only these four 60-degree sectors face the approach and opening platform.
  sectors = [5, 0, 1, 2];

function sector(field: Int16Array, index: number, step: number) {
  const xyz: number[] = [];
  const uv: number[] = [];
  const triangles: number[] = [];
  const stride = (columns - 1) / step + 1;
  for (let r = 0; r < rows; r += step) {
    const v = r / (rows - 1);
    const radius = 970 + v * 2130;
    for (let c = 0; c < columns; c += step) {
      const u = c / (columns - 1);
      const angle = Math.PI * ((u + sectors[index]) / 3 - 1 / 9);
      const h = field[(index * rows + r) * columns + c] / 16;
      xyz.push(Math.sin(angle) * radius, h, -Math.cos(angle) * radius);
      uv.push(u, 1 - v);
      const i = xyz.length / 3 - 1;
      if (r && c) {
        triangles.push(i - stride - 1, i - stride, i - 1, i - 1, i - stride, i);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(new Uint16BufferAttribute(triangles, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

export async function alpineRange(weatherTime: { value: number }, quality: number, stone: Promise<Texture>) {
  const [field, cliff, ...textures] = await Promise.all([
    readBinary('relief.bin').then(data => {
      const grid = new Int16Array(data);
      if (grid.length !== rows * columns * sectors.length) throw new Error('Invalid alpine relief');
      return grid;
    }),
    stone,
    ...sectors.map(i => sampler.loadAsync(asset('ridge' + i + '.webp')))
  ] as const);
  const stride = (q: number) => (q > 1 ? 1 : q === 0 ? 4 : 2);
  let q = quality;
  const meshes = textures.map((map: Texture, index: number) => {
    map.anisotropy = 4;
    const material = new ShaderMaterial({
      uniforms: { weatherTime, radiance: { value: map }, stone: { value: cliff } },
      vertexShader: distantVertex,
      fragmentShader: /* glsl */ `
        ${atmosphere}
        varying vec2 vUv;
        varying vec3 vWorld;
        uniform sampler2D radiance;
        uniform sampler2D stone;
        void main() {
          vec3 texel = texture2D(radiance, vUv).rgb;
          vec3 world = texel * texel * 1.65;
          // A vertical detail pass keeps the strata at their proper scale
          // even where the mountain wall occupies only a few DEM samples.
          vec2 p=vec2(vUv.x*10.+vWorld.y*.0007,vWorld.y*.0052+dot(vWorld.xz,vec2(.0035,-.0012)));
          vec3 surface=texture2D(stone,p).rgb;
          float snow=smoothstep(.28,.71,texel.b);
          float clefts=(surface.r-.5)*2.32+(surface.b-.5)*.57;
          world*=1.+(1.-.78*snow)*clamp(clefts,-.58,.57);
          gl_FragColor = vec4(aerialPerspective(world, vWorld), 1.);
          ${finish}
        }
      `
    });
    const mesh = new Mesh(sector(field, index, stride(q)), material);
    mesh.name = 'High alpine ridgeline ' + index;
    mesh.renderOrder = 200;
    return mesh;
  });
  return {
    meshes,
    setQuality(next: number) {
      if (stride(next) === stride(q)) return;
      q = next;
      meshes.forEach((mesh, i) => {
        mesh.geometry.dispose();
        mesh.geometry = sector(field, i, stride(q));
      });
    },
    dispose() {
      for (const mesh of meshes) mesh.material.uniforms.radiance.value.dispose();
    }
  };
}
