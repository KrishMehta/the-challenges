import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector3,
  type Frustum,
  type Texture
} from 'three';

import { asset, atmosphere, distantVertex, finish, readBinary, sampler } from './atmosphere';

const columns = 257,
  rows = 129,
  // Only these four 60-degree sectors face the approach and opening platform.
  sectors = [5, 0, 1, 2];

// Keep the supplied elevation samples, including the shared edges. The
// radial and transverse gradients use the same outboard samples at a seam.
function sector(field: Int16Array, index: number, step: number) {
  const width = (columns - 1) / step,
    depth = (rows - 1) / step;
  const n = (width + 1) * (depth + 1);
  const xyz = new Float32Array(n * 3),
    normal = new Float32Array(n * 3),
    uv = new Float32Array(n * 2);
  const triangles = new Uint16Array(width * depth * 6);
  const ring = rows * columns;
  const dc = Math.PI / (3 * (columns - 1)),
    dr = 2130 / (rows - 1);
  const pt = new Vector3();
  for (let i = 0; i <= width; i++) {
    const u = i / width;
    const angle = Math.PI * ((u + sectors[index]) / 3 - 1 / 9);
    const x = Math.sin(angle),
      z = -Math.cos(angle);
    const prev = i ? -1 : index ? -ring + columns - 2 : 0;
    const next = i < width ? 1 : index < sectors.length - 1 ? ring - columns + 2 : 0;
    for (let j = 0; j <= depth; j++) {
      const v = j / depth,
        r = 970 + 2130 * v;
      const k = index * ring + (j * columns + i) * step;
      const a = j ? -columns : 0,
        b = j < depth ? columns : 0;
      const slope = (field[k + b] - field[k + a]) / (16 * dr * ((b - a) / columns));
      const across = (field[k + next] - field[k + prev]) / (16 * dc * r * (next && prev ? 2 : 1));
      const id = i * (depth + 1) + j;
      pt.set(x * r, field[k] / 16, z * r).toArray(xyz, 3 * id);
      pt.set(z * across - x * slope, 1, -x * across - z * slope)
        .normalize()
        .toArray(normal, 3 * id);
      uv[2 * id] = u;
      uv[2 * id + 1] = 1 - v;
      if (i && j) {
        const left = id - depth - 1;
        const offset = ((i - 1) * depth + j - 1) * 6;
        triangles[offset] = left - 1;
        triangles[offset + 1] = id - 1;
        triangles[offset + 2] = left;
        triangles[offset + 3] = left;
        triangles[offset + 4] = id - 1;
        triangles[offset + 5] = id;
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(xyz, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setIndex(new BufferAttribute(triangles, 1));
  geometry.computeBoundingSphere();

  // During the pan, trim whole azimuth strips without splitting a draw.
  // Include the shared column in both neighbours or the skyline develops holes.
  const stripWidth = width / 16,
    stripDepth = depth / 8;
  // Several short bounds hug a diagonal strip more tightly than one box
  // stretching all the way from the foot of the mountain to the far ridge.
  const strips = Array.from({ length: 16 }, (_, i) =>
    Array.from({ length: 8 }, (_, j) => {
      const box = new Box3();
      for (let u = i * stripWidth; u <= (i + 1) * stripWidth; u++) {
        const start = u * (depth + 1) + j * stripDepth;
        for (let k = start; k <= start + stripDepth; k++) box.expandByPoint(pt.fromArray(xyz, k * 3));
      }
      return box;
    })
  );
  function visible(frustum: Frustum, strip: number) {
    for (const box of strips[strip]) if (frustum.intersectsBox(box)) return true;
    return false;
  }
  return {
    geometry,
    clip(frustum: Frustum) {
      let first = 0,
        end = strips.length;
      while (first < end && !visible(frustum, first)) first++;
      while (end > first && !visible(frustum, end - 1)) end--;
      const perStrip = triangles.length / strips.length;
      geometry.setDrawRange(first * perStrip, (end - first) * perStrip);
      return end > first;
    }
  };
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
  const grids = textures.map((_, i) => sector(field, i, stride(q)));
  const meshes = textures.map((map: Texture, index: number) => {
    map.anisotropy = 4;
    const material = new ShaderMaterial({
      uniforms: { weatherTime, radiance: { value: map }, stone: { value: cliff } },
      vertexShader: distantVertex,
      fragmentShader: /* glsl */ `
        ${atmosphere}
        varying vec2 vUv;
        varying vec3 vWorld, vSlope;
        uniform sampler2D radiance;
        uniform sampler2D stone;
        void main() {
          vec3 texel = texture2D(radiance, vUv).rgb;
          vec3 world = texel * texel * 1.65;
          // A vertical detail pass keeps the strata at their proper scale
          // even where the mountain wall occupies only a few DEM samples.
          vec2 p=vec2(vUv.x*10.+vWorld.y*.0007,vWorld.y*.0052+dot(vWorld.xz,vec2(.0035,-.0012)));
          vec3 surface=texture2D(stone,p).rgb;
          vec3 fine=texture2D(stone,vec2(vWorld.x-.43*vWorld.z,vWorld.y)*.0178 + .095*surface.gb).rgb;
          vec3 n=normalize(vSlope+vec3(surface.g-.5,surface.b-.5,fine.g-.5)*.72);
          float crest=smoothstep(98.,435.,vWorld.y);
          float ice=crest*smoothstep(.27,.79,texel.b+n.y*.18+.21*(fine.r-.5));
          float direct=smoothstep(.07,.8,dot(n,sun))*crest;
          float cleft=2.84*(surface.r-.5)+1.64*(fine.r-.5)+.66*(surface.b-.5);
          world*=1.+(1.-.56*ice)*clamp(cleft,-.69,.78);
          world*=mix(vec3(.69,.86,1.03),vec3(1.33,1.03,.78),direct);
          world+=vec3(.056,.102,.166)*ice;
          world+=vec3(.94,.501,.221)*direct*(.052+.77*ice)*(.48+surface.r);
          gl_FragColor = vec4(aerialPerspective(world, vWorld), 1.);
          ${finish}
        }
      `
    });
    const mesh = new Mesh(grids[index].geometry, material);
    mesh.name = 'High alpine ridgeline ' + index;
    mesh.renderOrder = 200;
    return mesh;
  });
  return {
    meshes,
    clip(frustum: Frustum) {
      for (const [i, mesh] of meshes.entries()) mesh.visible = grids[i].clip(frustum);
    },
    setQuality(next: number) {
      if (stride(next) === stride(q)) return;
      q = next;
      meshes.forEach((mesh, i) => {
        mesh.geometry.dispose();
        grids[i] = sector(field, i, stride(q));
        mesh.geometry = grids[i].geometry;
      });
    },
    dispose() {
      for (const mesh of meshes) mesh.material.uniforms.radiance.value.dispose();
    }
  };
}
