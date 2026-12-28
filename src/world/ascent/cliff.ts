import * as T from 'three';

import { partition } from './cull';
import { Batch, random, type Kit, type XYZ } from './kit';
import { clamp, ease, mix, TAU } from './layout';

const METERS = 40.5;

function hash(i: number, j: number) {
  const h = Math.sin(i * 217.571 + j * 317.043) * 46281.201;
  return h - Math.floor(h);
}

function lattice(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    f = ease(x - i),
    v = ease(y - j);
  return mix(mix(hash(i, j), hash(i + 1, j), f), mix(hash(i, j + 1), hash(i + 1, j + 1), f), v);
}

function wallX(y: number, z: number) {
  let x = -4.66;
  const rise = y + 3.6 * clamp(-z / METERS);
  x -= 6.9 * ease((rise - 4.4) / 9.3);
  x -= 6.9 * ease((y - 9.6 - 5.3 * clamp(-z / METERS)) / 9.3);
  x -= 6.9 * ease((y - 20.1) / 9.3);
  if (y < -5) x += Math.pow((-y - 5) / 148, 1.8) * 26;
  if (y > 39) x -= Math.min(40, 1.4 * (y - 39));
  if (z < -52) x -= Math.min(24, 0.34 * (-52 - z));
  return x;
}

function detail(y: number, z: number) {
  const fracture = lattice(z * 0.17 + Math.sin(y * 0.05), y * 0.14);
  const shelf = Math.sin(1.44 * y + z * 0.69 + 2.23 * lattice(z * 0.45, y * 0.23));
  return (
    (lattice(z * 0.075 + y * 0.012, y * 0.031) - 0.59) * 4.6 +
    (0.5 - Math.abs(lattice(z * 0.27 + y * 0.035, y * 0.11) - 0.54)) * 2.68 -
    1.05 +
    fracture * 0.49 +
    (lattice(z * 0.97, y * 0.74) - 0.6) * 0.8 +
    (lattice(z * 3.27, y * 3.96) - 0.5) * 0.22 +
    Math.tanh(shelf * 3.25) * 0.14
  );
}

export const cliffX = (y: number, z: number) => wallX(y, z) + detail(y, z);

// Cache the corner samples shared by many adjacent vertices. A 256-cell
// lattice covers the whole escarpment at every detail frequency.
function joints() {
  const field = new Float32Array(256 * 256);
  for (let i = 0; i < field.length; i++) field[i] = lattice((i & 255) - 128, (i >> 8) - 128);
  const at = (i: number, j: number) => field[((j + 128) & 255) * 256 + ((i + 128) & 255)];
  return (x: number, y: number) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = ease(x - i),
      v = ease(y - j);
    return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v);
  };
}

/** A folded mineral band crossed by steeper joints. Carve the beds inward
 * and darken the inside of each fissure. Keep the surveyed outer envelope. */
function bedrock(y: number, z: number, wall: number, noise: typeof lattice) {
  const u = z * 0.92 - y * 0.26,
    dip = y * 0.76 - wall * 0.41 + z * 0.23;
  const bent = dip + 2 * noise(u * 0.077, dip * 0.105) + 0.3 * noise(u * 0.43, dip * 0.48);
  const layer = noise(u * 0.15, bent * 0.43);
  const joint = noise(u * 0.43 + layer * 0.39, bent * 0.21);
  const ripple = noise(u * 0.25, bent * 0.93 + joint * 0.32);
  const a = clamp(1 - 7.4 * Math.abs(layer - 0.46)),
    b = clamp(1 - 9.2 * Math.abs(joint - 0.56));
  const lift = ease((layer - 0.4) * 8),
    lip = clamp((ripple - 0.49) * 13);
  const split = clamp(1 - 6 * Math.abs(ripple - 0.56));
  const inset =
    (a * 0.23 + b * 0.2 - 0.09 * lift + 0.075 + 0.075 * (1 - joint)) * (0.46 + 0.76 * noise(u * 0.17, bent * 0.16)) +
    0.12 * split -
    0.11 * lip;
  return {
    depth: clamp(inset, 0.01, 0.28),
    ao: clamp(0.98 - 0.38 * a - 0.32 * b + lift * 0.14 - 0.2 * split + 0.14 * lip, 0.38, 1.22)
  };
}

// Interpolate the rendered triangles so a ledge growing out of an inclined
// face meets it all along its length. Only needed while building the cliff.
function support(p: Float32Array, limit: Float32Array, stride: number, z0: number, y0: number, dz: number, dy: number) {
  return (y: number, z: number, offset = 0) => {
    const u = (z - z0) * dz,
      v = (y - y0) * dy,
      i = Math.floor(u),
      j = Math.floor(v);
    // The jitter of each grid vertex is less than half a cell.
    for (let k = 0; k < 4; k++) {
      const s = i + (k & 1 ? (u - i < 0.5 ? -1 : 1) : 0),
        t = j + (k & 2 ? (v - j < 0.5 ? -1 : 1) : 0);
      const a = (s + t * stride) * 3,
        c = a + 3 * (stride + 1);
      const cz = p[c + 2] - p[a + 2],
        cy = p[c + 1] - p[a + 1];
      const rz = z - p[a + 2],
        ry = y - p[a + 1];
      const b = a + 3 * (rz * cy > ry * cz ? 1 : stride);
      const bz = p[b + 2] - p[a + 2],
        by = p[b + 1] - p[a + 1];
      const area = bz * cy - by * cz;
      const beta = (rz * cy - ry * cz) / area,
        gamma = (ry * bz - rz * by) / area;
      const alpha = 1 - beta - gamma;
      if (!(alpha >= 0 && beta >= 0 && gamma >= 0)) continue;
      const base = alpha * p[a] + beta * p[b] + gamma * p[c];
      const cap = alpha * limit[a / 3] + beta * limit[b / 3] + gamma * limit[c / 3];
      return Math.min(base + offset, cap + 0.075);
    }
    return cliffX(y, z) - 0.19;
  };
}

function ledges(face: ReturnType<typeof support>, start: number, ix: number[]) {
  const rand = random(31099),
    p: number[] = [],
    c: number[] = [],
    plants: XYZ[] = [];
  // Each section runs from a buried root to a projecting lip and then
  // back inside the host rock. Adjacent broken beds share their dip.
  const profile = [
    [-0.72, -1, 0.51],
    [-0.41, -0.05, 0.58],
    [-0.22, 0.34, 0.72],
    [0.025, 0.96, 0.86],
    [0.26, 0.87, 1.04],
    [0.38, 0.17, 1.11],
    [0.55, -1, 0.66]
  ];
  for (let group = 0; group < 92; group++) {
    const z0 = -56 + rand() * 72,
      y0 = -8 + rand() * 31;
    const width = 2.36 + rand() * 6.3,
      dip = -0.19 + 0.355 * (rand() - 0.5);
    const series = 2 + Math.floor(rand() * 2.22);
    for (let layer = 0; layer < series; layer++) {
      const z = z0 + (rand() - 0.5) * width;
      const y = y0 + layer * width * 0.15 + dip * (z - z0);
      const span = width * (0.49 + rand() * 0.73);
      const h = Math.min(2.61, span * (0.17 + rand() * 0.32));
      const reach = 0.132 + rand() * 0.21,
        warm = rand() * 0.12;
      const count = Math.ceil(span / 0.35) + 2;
      const bend = 0.23 * rand() - 0.11,
        shear = rand() * 0.39 - 0.19,
        stagger = rand() * 0.32 - 0.16;
      for (let i = 0; i <= count; i++) {
        const t = i / count,
          along = span * (t - 0.5);
        const edge = clamp(Math.min(t, 1 - t) * 4.5);
        const depth = reach * (0.73 + rand() * 0.4) * edge;
        const thick = h * (0.54 + rand() * 0.23 + 0.19 * edge);
        const base = y + along * dip + Math.abs(along + stagger * span) * bend + (rand() - 0.5) * h * 0.095;
        for (let j = 0; j < profile.length; j++) {
          const [v, s, light] = profile[j];
          const zz = z + along + shear * v * thick;
          const yy = base + thick * (v + (rand() - 0.5) * 0.056);
          const xx = face(yy, zz, depth * s - (1 - edge) * 0.55 + (rand() - 0.5) * 0.052);
          const value = light * (0.72 + rand() * 0.22);
          if (j === 4 && i === Math.floor(count * 0.55) && layer === 0 && xx > face(yy + 0.075, zz) + 0.082)
            plants.push([xx - 0.042, yy - 0.014, zz]);
          const n = start + p.length / 3;
          p.push(xx, yy, zz);
          c.push(value * (0.89 + warm), value * 0.94, value * (1.02 - warm * 0.6));
          if (i && j) {
            const a = n - profile.length - 1;
            ix.push(a, a + 1, n, a, n, n - 1);
          }
        }
      }
    }
  }
  return { p, c, plants };
}

function append(grid: Float32Array, extra: number[]) {
  const out = new Float32Array(grid.length + extra.length);
  out.set(grid);
  out.set(extra, grid.length);
  return out;
}

function sheets(
  kit: Kit,
  parent: T.Group,
  noise: typeof lattice,
  fromZ: number,
  toZ: number,
  low: number,
  high: number,
  nz: number,
  ny: number,
  close: boolean
) {
  const g = new T.BufferGeometry();
  const limit = new Float32Array((nz + 1) * (ny + 1));
  let points = new Float32Array(limit.length * 3),
    colors = new Float32Array(points.length);
  const ix: number[] = [],
    rand = random(39);
  let n = 0;
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nz; i++) {
      const z = mix(fromZ, toZ, (i + (i > 0 && i < nz ? (rand() - 0.5) * 0.44 : 0)) / nz);
      const y = mix(low, high, (j + (j > 0 && j < ny ? (rand() - 0.5) * 0.32 : 0)) / ny);
      const f = detail(y, z);
      const distance = clamp((Math.max(z, -z - METERS, -y) - 32) / 100);
      const lateral = distance * 18 * (noise(y * 0.023, z * 0.046) - 0.57);
      const wall = wallX(y, z);
      const rock = bedrock(y, z, wall, noise);
      limit[n] = wall + f * (1 + distance * 1.75) + lateral - (close ? 0 : 2.33);
      points.set([limit[n] - rock.depth, y, z], n * 3);
      const warm = noise(z * 0.32, y * 0.21);
      const light =
        rock.ao *
        clamp(
          (0.91 + f * 0.135) * (0.63 + 0.48 * noise(z * 0.085, y * 0.135)) * (0.76 + noise(z * 0.51, y * 0.6) * 0.36),
          0.17,
          1.38
        );
      const blue = 0.89 + (1 - warm) * 0.24;
      colors.set([light * (0.86 + 0.22 * warm), light * 0.977, light * blue], n * 3);
      if (i && j) {
        const a = n - nz - 2;
        ix.push(a, n - 1, n, a, n, a + 1);
      }
      n++;
    }
  }
  let plants: XYZ[] = [];
  if (close) {
    const face = support(points, limit, nz + 1, fromZ, low, nz / (toZ - fromZ), ny / (high - low));
    const lips = ledges(face, n, ix);
    plants = lips.plants;
    points = append(points, lips.p);
    colors = append(colors, lips.c);
  }
  g.setAttribute('position', new T.BufferAttribute(points, 3));
  g.setAttribute('color', new T.BufferAttribute(colors, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  const rock = new T.Mesh(g, kit.mat.strata);
  rock.name = 'Gneiss wall';
  rock.receiveShadow = close;
  rock.castShadow = close;
  const strips = partition(rock);
  parent.add(...strips);
  return { strips, plants };
}

export function vegetation(kit: Kit, batch: Batch, p: XYZ, size: number, rand: () => number, strands = 32) {
  if (rand() < 0.45)
    batch.put(
      kit.scans.fern,
      'fern',
      [p[0], p[1] + 0.122 * size, p[2]],
      [size, size * 0.62, size],
      [0, rand() * TAU, 0],
      0xb8c782
    );
  const g = new T.BufferGeometry(),
    v: number[] = [],
    uv: number[] = [],
    c: number[] = [],
    ix: number[] = [];
  const cc = new T.Color();
  for (let i = 0; i < strands; i++) {
    const angle = rand() * TAU,
      bend = rand() * 0.62,
      r = rand() * 0.27 * size,
      h = (0.08 + rand() * 0.28) * size,
      w = 0.012 * size;
    const x = r * Math.sin(angle),
      z = r * Math.cos(angle),
      j = v.length / 3;
    const sx = Math.cos(angle) * w,
      sz = -Math.sin(angle) * w;
    const bx = bend * h * Math.sin(angle),
      bz = bend * h * Math.cos(angle);
    v.push(
      x - sx,
      -0.025,
      z - sz,
      x + sx,
      -0.025,
      z + sz,
      x + sx * 0.64 + bx * 0.38,
      h * 0.57,
      z + sz * 0.64 + bz * 0.38,
      x - sx * 0.64 + bx * 0.38,
      h * 0.57,
      z - sz * 0.64 + bz * 0.38,
      x + bx,
      h,
      z + bz
    );
    uv.push(0, 0, 1, 0, 1, h * 0.031, 0, h * 0.031, 0.5, h * 0.14);
    cc.setHex(rand() < 0.48 ? 0xa99750 : rand() < 0.64 ? 0xab9e5d : 0x7e9443);
    for (const a of [0.32, 0.32, 0.8, 1.03, 1.56]) c.push(cc.r * a, cc.g * a, cc.b * a);
    ix.push(j, j + 1, j + 2, j + 2, j + 3, j, j + 2, j + 4, j + 3);
  }
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  batch.put(g, 'leaf', p);
  g.dispose();
}

export function createCliff(kit: Kit, scene: T.Scene, compact: boolean) {
  const root = new T.Group();
  scene.add(root);
  root.name = 'North escarpment';
  const noise = joints();
  const { plants } = sheets(kit, root, noise, -68, 27, -22, 40, compact ? 181 : 278, compact ? 101 : 156, true);
  sheets(kit, root, noise, -319, 36, -250, 66, 81, 51, false);
  const foreground = new Batch(),
    rand = random(412);
  for (const point of plants) {
    if (rand() < 0.52) vegetation(kit, foreground, point, 0.32 + rand() * 0.57, rand, 18);
  }
  foreground.bake(kit, root, false);
}
