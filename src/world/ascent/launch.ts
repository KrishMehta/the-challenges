import * as T from 'three';

import { A, Batch, random, V, type Kit, type XYZ } from './kit';
import { cliffX, vegetation } from './cliff';
import { standardCloth, makeFlag, updateFlags, type Flag } from './cloth';
import { TAU, mix, posts } from './layout';

// The launch court and first axle share the dimensions of the supplied course.
const LOG_FROM = 3,
  LOG_TO = 7.572,
  LOG_R = 0.54;

const sides = [-1, 1];
const brickTints = [0xbab2a3, 0xd6cabb, 0xaaa599, 0xc7c2b8, 0xdcd4c9];

function pick(rand: () => number) {
  return brickTints[Math.floor(rand() * brickTints.length)];
}

function hardware(b: Batch, p: XYZ, w = 0.11) {
  const [x, y, z] = p;
  b.rod('iron', [x, y, z], [x, y + 0.014, z], w, 8);
  b.rod('brass', [x, y + 0.009, z], [x, y + 0.029, z], w * 0.46, 7);
}

function platform(b: Batch, kit: Kit) {
  const rand = random(-1394);
  const y = 0,
    z0 = 10,
    z1 = -3,
    x = -0.35,
    l = 13,
    w = 7.65,
    dir = 1;
  b.box(
    'granite',
    [x - 0.75, y - 1.42, (z0 + z1) / 2],
    [w + 1.25, 2.39, l - 0.1],
    0.08,
    0xa29687,
    [0, 0, 0],
    [l / 3.16, 0.94]
  );
  b.box(
    'cobble',
    [x, y - 0.115, (z0 + z1) / 2],
    [w - 0.07, 0.23, l - 0.09],
    0.044,
    0xd0c8b8,
    [0, 0, 0],
    [w / 3.3, l / 3.3, 0.041, -10]
  );
  const count = Math.round(l / 0.95);
  for (let j = 0; j < count; j++) {
    const u = (j + 0.5) / count,
      z = mix(z0, z1, u);
    const extra = rand() * 0.012;
    for (const side of sides) {
      const xx = x + (w / 2 - 0.245) * side;
      b.box(
        'stone',
        [xx, y - 0.191 + extra, z],
        [0.5, 0.43, l / count - 0.017],
        0.04,
        pick(rand),
        [0, (rand() - 0.5) * 0.014, 0],
        [0.66, 0.78, rand(), rand()]
      );
      const t = rand() * 1.8 + 0.86;
      b.put(
        kit.scans.boulder,
        'boulder',
        [xx - 0.26, y - 2.61 - rand() * 0.69, z],
        [t * 1.18, t * 1.6, t * 1.64],
        [rand(), rand() * TAU, rand() * 0.56],
        0x8f867d
      );
    }
  }
  for (let j = 0; j < 4; j++) {
    const t = j / 3;
    const z = z1 + dir * 0.206;
    b.box(
      'stone',
      [x + (t - 0.5) * (w - 0.99) * 0.75, y - 0.116, z],
      [(w - 0.99) * 0.25 - 0.012, 0.26, 0.461],
      0.028,
      pick(rand),
      [0, 0, 0],
      [0.56, 0.43, rand(), rand()]
    );
  }

  for (let j = 0; j < 12; j++) {
    const z = z0 - 0.36 - j * 0.796;
    const top = 0.32 + rand() * 0.24;
    b.box(
      'stone',
      [x - w / 2 + 0.092, top / 2 - 0.05, z],
      [0.86, top, 0.82],
      0.06,
      0xa69c91,
      [0, 0.028 * Math.sin(j * 6.12), 0],
      [0.7, 0.52, j * 0.73, j * 0.27]
    );
    const xx = x + w / 2 - 0.3;
    if (z > 1.1) {
      b.box(
        'granite',
        [xx, 0.14, z],
        [0.58, 0.46, 0.79],
        0.055,
        pick(rand),
        [0, 0, 0],
        [0.55, 0.4, j * 0.34, j * 0.61]
      );
      b.box(
        'stone',
        [xx, 0.44, z],
        [0.67, 0.16, 0.814],
        0.027,
        pick(rand),
        [0, 0, 0],
        [0.68, 0.72, j * 0.574, j * 0.251]
      );
      if (j % 3 === 0) {
        b.box('iron', [xx, 0.254, z], [0.602, 0.376, 0.12], 0.009, 0xb6a591);
        b.box('iron', [xx, 0.454, z], [0.676, 0.163, 0.12], 0.009, 0xb6a591);
        b.rod('brass', [xx - 0.297, 0.265, z], [xx - 0.316, 0.265, z], 0.031, 8);
        for (const k of sides) hardware(b, [xx + k * 0.221, 0.531, z], 0.041);
      }
    }
  }
  const footings = Object.values(posts);
  for (let j = 0; j < 130; j++) {
    const side = rand() < 0.56 ? -1 : 1,
      edge = x + side * (w / 2 - 0.43 - rand() ** 2 * 0.96);
    let z = mix(z0, z1, rand());
    const s = 0.023 + rand() ** 3 * 0.27;
    for (const [px, pz] of footings) {
      const distance = Math.abs(pz - z);
      if (Math.abs(px - edge) < 0.62 && distance < 0.69) {
        const sign = z < pz && pz > z1 + 1.38 ? -1 : 1;
        z = pz + sign * (0.69 + 0.65 * distance);
      }
    }
    // Keep the squad's stopping points free of stones and tall blades.
    const xx = side > 0 && z > 2.38 && z < 3.74 ? Math.max(2.57, edge) : edge;
    b.put(
      kit.scans.boulder,
      'boulder',
      [xx, 0.009, z],
      [s, s * 0.7, s * 1.2],
      [rand(), rand() * TAU, rand()],
      pick(rand)
    );
    if (j % 4 === 0) vegetation(kit, b, [xx, -0.02, z], rand() * 0.91 + 0.31, rand);
  }
  for (const side of sides) {
    b.beam('timber', [side * 0.751, -0.23, -2.24], [side * 0.751, -0.23, -3.25], 0.38, 0.39, 0.031);
    b.rod('iron', [side * 1.16, -0.466, -3.12], [side * 0.225, -0.466, -3.12], 0.14, 14);
    for (let j = 0; j < 2; j++) hardware(b, [side * 0.764, 0.018, -2.85 + j * 0.265], 0.06);
  }
  b.box('iron', [0, 0.013, -2.57], [2.51, 0.028, 0.155], 0.005);
  for (const side of sides) {
    b.box('iron', [side * 1.253, 0.011, -2.57], [0.17, 0.036, 0.233], 0.009);
    hardware(b, [side * 1.256, 0.031, -2.57], 0.049);
  }
  for (const s of [-1, 1]) b.box('brass', [0, 0.03, -2.57 + s * 0.058], [2.51, 0.006, 0.013]);
  for (let j = -3; j <= 3; j++) hardware(b, [j * 0.368, 0.03, -2.57], 0.034);

  for (const side of sides)
    b.beam('paint', [side * 0.44, 0.017, -2.15], [side * 0.016, 0.017, -2.305], 0.039, 0.009, 0, 0xd6bf92);
}

// Axle and narrow iron tyres. Radial flanges move with the timber.
function spinningLog(kit: Kit, parent: T.Object3D) {
  const root = new T.Group(),
    b = new Batch();
  root.name = 'The axle';
  root.position.set(0, -LOG_R, -(LOG_FROM + LOG_TO) * 0.5);
  const r = LOG_R,
    l = LOG_TO - LOG_FROM;
  b.rod('bark', [0, 0, -l / 2], [0, 0, l / 2], r, 48, 0xe8c89a);
  b.rod('iron', [0, 0, -l * 0.6], [0, 0, l * 0.6], r * 0.3, 24);
  for (const side of sides) {
    for (const h of [0.225, 0.525]) {
      const z = side * (l / 2 - h);
      b.rod('iron', [0, 0, z - 0.062], [0, 0, z + 0.062], r + 0.016, 44);
      for (const t of sides) b.hoop('brass', [0, 0, z + t * 0.058], r + 0.014, 0.012, [0, 0, 0], 44);
      for (let i = 0; i < 12; i++) {
        const u = Math.sin((TAU * i) / 12),
          v = Math.cos((TAU * i) / 12);
        b.rod('brass', [u * r, v * r, z], [u * (r + 0.033), v * (r + 0.033), z], 0.027, 7);
      }
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6,
      x = Math.sin(a),
      y = Math.cos(a);
    for (let j = 0; j < 3; j++) {
      b.box('paint', [x * (r + 0.002), y * (r + 0.002), 0.21 * (j - 1)], [0.055, 0.006, 0.133], 0.001, 0xecc896, [
        0,
        0,
        -a
      ]);
    }
  }
  b.bake(kit, root);
  parent.add(root);
  return root;
}

// Only the silhouettes are readable this far from the viewer. Keep the real
// spacing, carved step numbers and the upper flight disappearing into rock.
function galleries(b: Batch) {
  const rand = random(81031);
  function deck(x: number, z0: number, z1: number, width: number, y: number, rise = 0) {
    const angle = Math.atan2(rise, z0 - z1);
    const n = Math.ceil((z0 - z1) / 0.32);
    for (const s of sides) {
      const at = x + s * (width / 2 - 0.21);
      b.beam('timber', [at, y - 0.37, z0], [at, y + rise - 0.37, z1], 0.27, 0.35, 0.019, 0x927555);
      const z = mix(z0, z1, 0.5 + s * 0.405);
      const base = y + rise * (0.5 + s * 0.405) - 0.676;
      const left = Math.min(cliffX(base, z) - 1.75, x - 7.25);
      b.beam('timber', [left, base, z], [x + width * 0.5, base, z], 0.43, 0.43, 0.024, 0x887961);
      b.beam('timber', [left, base - 4.63, z], [x + width * 0.5 - 0.41, base - 0.18, z], 0.42, 0.38, 0.018, 0x74634d);
      const anchor = x - width * 0.5 - 0.13;
      b.rod('iron', [anchor, base - 0.4, z], [anchor, base + 0.93, z], 0.085);
      const seat = cliffX(base, z);
      b.box('iron', [seat - 0.07, base, z], [0.63, 0.76, 0.81], 0.038, 0xb7ac99);
      b.box('iron', [seat + 0.18, base, z], [0.265, 0.54, 0.595], 0.012, 0xbaa998);
      for (const k of sides) {
        b.rod('brass', [seat + 0.22, base, z + k * 0.226], [seat + 0.338, base, z + k * 0.226], 0.038, 8);
        b.rod(
          'brass',
          [seat - 0.07, base + k * 0.216, z + 0.364],
          [seat - 0.07, base + k * 0.216, z + 0.423],
          0.061,
          8
        );
      }
      const high = Math.min(cliffX(base + 4, z) + 0.27, anchor - 1.64);
      b.chain([anchor, base + 0.86, z], [high, base + 4, z], 0.082);
      b.rod('iron', [high - 0.93, base + 4, z], [high + 0.12, base + 4, z], 0.092, 10);
      b.rod('brass', [high + 0.065, base + 4, z], [high + 0.14, base + 4, z], 0.161, 10);
      for (const v of [0.24, 1.4, 3.18]) b.box('iron', [x + width * 0.5 - v, base, z], [0.146, 0.454, 0.465], 0.008);
    }
    for (let j = 0; j < n; j++) {
      const u = (j + 0.5) / n,
        z = mix(z0, z1, u),
        top = y + rise * u;
      b.box(
        'timber',
        [x, top - 0.084, z],
        [width - 0.04 * rand(), 0.164, (z0 - z1) / (n * Math.cos(angle)) - 0.011],
        0.012,
        pick(rand),
        [angle, 0, 0],
        [1.58, 0.25, rand(), rand()]
      );
      if (j % 2 === 0) for (const s of sides) hardware(b, [x + s * (width * 0.5 - 0.24), top, z], 0.043);
    }
    b.box('iron', [x, y + rise - 0.011, z1 + 0.16], [width, 0.026, 0.092], 0.006);
    b.box('brass', [x, y + rise + 0.005, z1 + 0.16], [width, 0.006, 0.014]);
  }
  deck(0, -LOG_TO, -11.32, 3.64, 0.035);
  deck(0, -26.98, -31.43, 4, 2.8);
  deck(0, -31.43, -36.12, 2.55, 2.8, 1.42);
  deck(0, -38.02, -40.5, 3.42, 4.6);
  deck(-6.9, -34.82, -40.5, 3.58, 9.8);
  for (const [idx, [x, z, y, w, d]] of [
    [0.22, -13.74, 0.53, 2.06, 2],
    [-0.22, -17.28, 1.1, 1.96, 1.88],
    [0.27, -20.86, 1.66, 1.88, 1.82],
    [-0.16, -24.42, 2.23, 1.82, 1.78]
  ].entries()) {
    b.box('granite', [x, y - 5.12, z], [w - 0.33, 9.4, d - 0.31], 0.078, 0xa69c91, [0, 0, 0], [0.67, 2.78]);
    b.box('stone', [x, y - 0.52, z], [w - 0.1, 0.31, d - 0.105], 0.057, 0x958c7e);
    b.box('stone', [x, y - 0.179, z], [w, 0.358, d], 0.041, 0xded5c3);
    for (const dy of [0.369, 0.68, 2.71, 5.63])
      b.box('iron', [x, y - dy, z], [w - 0.08, 0.077, d - 0.08], 0.01, 0xc5af8a);
    for (const s of sides) {
      b.beam(
        'timber',
        [x + 0.4, y - 3.08, z + s * 0.45],
        [-7.28, y - 7.91, z + s * 0.45],
        0.326,
        0.326,
        0.018,
        0x90806a
      );
      for (const v of sides) hardware(b, [x + s * (w / 2 - 0.148), y + 0.005, z + v * (d / 2 - 0.148)], 0.069);
    }
    for (const side of sides) {
      // Fold narrow corner caps over the lip of each numbered stone.
      const dx = x + side * (w * 0.5 - 0.154);
      b.box('iron', [dx, y - 0.163, z + d * 0.5], [0.178, 0.289, 0.033]);
      b.box('brass', [dx, y - 0.173, z + d * 0.5 + 0.021], [0.052, 0.264, 0.014]);
      b.rod('brass', [dx, y - 0.118, z + d * 0.5 + 0.012], [dx, y - 0.118, z + d * 0.5 + 0.042], 0.058, 8);
    }
    b.rod('iron', [x, y - 1.32, z + 0.71], [x, y - 1.32, z + d / 2 - 0.024], 0.165, 10);
    b.hoop('brass', [x, y - 1.32, z + d / 2 - 0.007], 0.118, 0.018);
    for (let j = 0; j <= idx; j++)
      b.box('paint', [x + (j - idx * 0.5) * 0.063, y - 0.174, z + d / 2 + 0.001], [0.019, 0.113, 0.006]);
  }
  // A stone switchback winds up to the second banner.
  for (let j = 0; j < 27; j++) {
    const t = (j + 0.5) / 27,
      a = t * Math.PI,
      top = 4.6 + t * 5.2;
    const pt = (r: number, y: number): XYZ => [-3.45 + Math.cos(a) * r, y, -40.5 - Math.sin(a) * r];
    b.box('stone', pt(3.45, top - 0.218), [3.14, 0.435, 0.61], 0.036, pick(rand), [0, a, 0]);
    b.box(
      'granite',
      pt(3.45, top / 2 - 0.39),
      [2.85, top, 0.59],
      0,
      0xa6a9ac,
      [0, a, 0],
      [0.213, top / 3.52, t * 5.29, 0.1]
    );
    for (const side of sides) {
      const r = 3.45 + 1.49 * side;
      if (j % 3 === 0) b.rod('iron', pt(r, top), pt(r, top + 1.21), 0.06, 7);
      b.box('timber', pt(r, top + 0.95), [0.09, 0.12, 0.6], 0, 0xc5a891, [Math.atan2(5.2, Math.PI * r), a, 0]);
    }
  }
}

// Animated slats and copper binding on the silhouetted wheel at the far turn.
function wheel(kit: Kit, root: T.Object3D, supports: Batch) {
  const mill = new T.Group(),
    rim = new Batch();
  mill.position.set(0, 4.61, -34.55);
  root.add(mill);
  const r = 3.2,
    start = 0.745,
    arc = TAU - start * 2,
    age = random(2379);
  for (let j = 0; j < 52; j++) {
    const a = start + (arc * (j + 0.5)) / 52;
    const at = (x: number, offset: number): XYZ => [x, (r + offset) * Math.sin(a), (r + offset) * Math.cos(a)];
    rim.box(
      'timber',
      [0, r * Math.sin(a), r * Math.cos(a)],
      [3.6, 0.192, (r * arc) / 52 - 0.011],
      0,
      pick(age),
      [A - a, 0, 0],
      [2.36, 0.34, age(), age()]
    );
    for (const side of sides) {
      rim.box(
        'iron',
        [side * 1.53, (r + 0.105) * Math.sin(a), (r + 0.105) * Math.cos(a)],
        [0.215, 0.041, (r * arc) / 52 + 0.013],
        0,
        0xcdc5ac,
        [A - a, 0, 0]
      );
      const x = 1.53 * side;
      rim.rod('brass', at(x, 0.119), at(x, 0.151), 0.056, 6);
      rim.box('iron', at(x, -0.101), [0.163, 0.03, (r * arc) / 52], 0, 0xb1a994, [A - a, 0, 0]);
      rim.rod('brass', at(x, -0.118), at(x, -0.153), 0.051, 6);
      if (j % 4 === 1) rim.box('brass', at(x - side * 0.149, 0.107), [0.1, 0.026, 0.054], 0, 0xffe4b5, [A - a, 0, 0]);
    }
  }
  for (const side of sides) {
    const x = side * 1.72;
    for (const off of [-0.088, 0.149]) {
      rim.hoop('iron', [x, 0, 0], r + off, 0.115, [0, A, 0], 62, 7);
      rim.hoop('brass', [x + 0.11 * side, 0, 0], r + off, 0.019, [0, A, 0], 62, 5);
    }
    for (let k = 0; k < 10; k++) {
      const a = (k * TAU) / 10;
      rim.beam('timber', [x, 0, 0], [x, r * Math.sin(a), r * Math.cos(a)], 0.18, 0.23, 0.02, 0x997351);
    }
    rim.rod('iron', [x - 0.26, 0, 0], [x + 0.26, 0, 0], 0.47, 18);
    rim.box('iron', [0, r * Math.sin(start * side), r * Math.cos(start * side)], [3.6, 0.253, 0.128], 0.014, 0xffffff, [
      A - start * side,
      0,
      0
    ]);
    for (const sign of sides)
      supports.beam(
        'timber',
        [side * 2.45, -1.59, -34.55 + sign * 3.67],
        [side * 2.45, 5.28, -34.55],
        0.426,
        0.41,
        0.045,
        0x937451
      );
    supports.rod('iron', [x, 4.61, -34.55], [side * 2.9, 4.61, -34.55], 0.245, 18);
    supports.box('iron', [side * 2.45, 4.61, -34.55], [0.65, 0.84, 0.88], 0.085);
    supports.rod('brass', [side * 2.88, 4.61, -34.55], [side * 3.02, 4.61, -34.55], 0.312, 18);
    supports.beam('timber', [-8, -1.8, -34.55 + side * 3.67], [2.87, -1.8, -34.55 + side * 3.67], 0.55, 0.54, 0.04);
    supports.beam('timber', [-8, -8.2, -34.55 + side * 3.67], [2.27, -1.96, -34.55 + side * 3.67], 0.55, 0.46, 0.04);
    for (const sign of sides)
      supports.chain([side * 2.45, 4.81, -34.55], [side * 2.45, 1.5, -34.55 + sign * 3.35], 0.091, true);
  }
  rim.bake(kit, mill, false);
  return mill;
}

// The squad passes under a shallow ribbed gate on the way onto the rocks.
// Its piers frame the valley from the passage without crossing the camera.
function gate(b: Batch) {
  const z = 9.08,
    r = 2.53,
    spring = 2.47;
  const rand = random(3121);
  for (const side of sides) {
    const x = side * (r + 0.29);
    b.box('granite', [x + side * 0.7, 2.75, z + 0.94], [1.99, 5.6, 2.68], 0, 0x706555, [0, 0, 0], [1.1, 2.7]);
    for (let j = 0; j < 6; j++) {
      const y = ((j + 0.5) * spring) / 6;
      b.box(
        'stone',
        [x, y, z],
        [0.72, spring / 6 + 0.014, 1.42],
        0.025,
        pick(rand),
        [0, 0, 0],
        [0.44, 0.37, rand(), rand()]
      );
    }
    for (const dz of [-0.56, 0.56]) {
      b.rod('stone', [side * (r - 0.08), 0, z + dz], [side * (r - 0.08), spring, z + dz], 0.185, 16, 0xc5b18b);
      for (const y of [0.12, 0.24, spring - 0.24, spring - 0.14])
        b.rod('stone', [side * (r - 0.08), y, z + dz], [side * (r - 0.08), y + 0.084, z + dz], 0.24, 12);
      b.rod('brass', [side * (r - 0.08), spring - 0.15, z + dz], [side * (r - 0.08), spring - 0.11, z + dz], 0.255, 12);
    }
    b.box('stone', [x, spring - 0.088, z], [1.06, 0.2, 1.61], 0.047, 0xb19d86);
    b.box('stone', [x, 0.11, z], [1.01, 0.258, 1.5], 0.045, 0xc5b89b);
    b.box('iron', [x + side * 0.07, 1.4, z + 0.749], [0.13, 1.75, 0.057], 0.014, 0x837c72);
    for (const y of [0.69, 1.06, 1.69, 2.08])
      b.rod('brass', [x + side * 0.07, y, z + 0.76], [x + side * 0.07, y, z + 0.811], 0.035, 9);
  }
  const segments = 21;
  for (let j = 0; j < segments; j++) {
    const a = ((j + 0.5) * Math.PI) / segments;
    const point = (radius: number, dz: number): XYZ => [radius * Math.cos(a), spring + radius * Math.sin(a), z + dz];
    b.box('stone', point(r + 0.24, 0), [0.72, 0.42, 1.46], 0.02, pick(rand), [0, 0, a], [0.54, 0.24, rand(), rand()]);
    for (const dz of [-0.56, 0.56])
      b.box('stone', point(r - 0.068, dz), [0.35, 0.362, 0.35], 0.047, 0xb9a481, [0, 0, a]);
  }
}

function ropes(b: Batch) {
  for (const [x, y, z] of [
    [3.605, 0.04, -1.3],
    [1.95, 0.075, -7.93],
    [1.38, 0.57, -13.74],
    [1.34, 1.7, -20.86],
    [2.13, 2.84, -27.6]
  ]) {
    b.rod('iron', [x - 0.44, y - 0.153, z], [x, y - 0.153, z], 0.074, 9);
    b.hoop('brass', [x, y - 0.042, z], 0.126, 0.03, [0, A, 0]);
    b.rod('rope', [x, y - 0.15, z], [x, y - 8, z], 0.048, 9);
    for (let j = 0; j < 9; j++)
      b.rod('rope', [x, y - j * 0.82 - 0.29, z], [x, y - j * 0.82 - 0.384, z], 0.07, 9, 0xc1985b);
    b.rod('brass', [x, y - 8, z], [x, y - 8.124, z], 0.061, 9);
  }
}

function nextFlight(b: Batch) {
  const orb = new T.SphereGeometry(0.97, 18, 12);
  for (let j = 0; j < 3; j++) {
    const x = -6.9 + 0.14 * Math.sin(j * 2.27),
      y = 12.38 + 0.54 * j,
      z = -31.93 + 4.2 * j;
    const top = y + 4.12 + (j % 2) * 0.17,
      centre = y + 1.157;
    b.beam('timber', [cliffX(top, z) - 1.5, top + 0.3, z], [x + 1.94, top + 0.3, z], 0.432, 0.436, 0.015, 0x958b7e);
    b.beam(
      'timber',
      [x - 3.62, top + 0.09, z],
      [cliffX(top - 3.96, z) - 0.73, top - 3.96, z],
      0.38,
      0.36,
      0.023,
      0x796353
    );
    b.rod('iron', [x, top + 0.3, z], [x, centre + 0.98, z], 0.086, 8);
    b.put(orb, 'forge', [x, centre, z], [1, 1, 1], [0, j * 1.28, 0], 0x8b8b91, [2, 1.36]);
    for (const s of sides) {
      b.hoop('iron', [x, centre + s * 0.57, z], 0.785, 0.06, [A, 0, 0], 24, 6);
      b.hoop('brass', [x, centre + s * 0.092, z], 0.97, 0.026, [A, 0, 0], 24, 5);
      b.rod('iron', [x + s * 0.459, y - 0.04, z], [x + s * 0.459, centre - 0.743, z], 0.063, 9);
    }
    b.rod('brass', [x - 0.54, y, z], [x + 0.54, y, z], 0.041, 9);
    if (j === 1) b.rod('rope', [x + 0.85, y + 0.79, z], [x + 0.85, y - 8, z], 0.041, 9);
  }
  orb.dispose();
}

export class Launch {
  root = new T.Group();
  braziers: T.Vector3[] = [];
  flags: Flag[] = [];
  cloth: T.MeshStandardMaterial[] = [];
  axle: T.Group;
  mill: T.Group;

  constructor(kit: Kit, scene: T.Scene) {
    scene.add(this.root);
    this.axle = spinningLog(kit, this.root);
    const b = new Batch();
    platform(b, kit);
    gate(b);
    ropes(b);
    const { leftFire, rightFire, leftFlag, rightFlag } = posts;
    this.firebasket(b, leftFire[0], 0.026, leftFire[1], 1.59);
    this.firebasket(b, rightFire[0], 0.152, rightFire[1], 1.294);
    b.rod('brass', [rightFire[0], 0.548, rightFire[1]], [rightFire[0], 0.616, rightFire[1]], 0.153, 12);
    this.standard(b, leftFlag[0], 0.005, leftFlag[1], 5.93, 1.25, 0, -1);
    this.standard(b, rightFlag[0], 0.022, rightFlag[1], 5.17, 1.03, 0, 1);
    this.standard(b, -1.52, 0.06, -10.67, 3.7, 0.68, 0, -1);
    b.bake(kit, this.root);
    galleries(b);
    nextFlight(b);
    this.mill = wheel(kit, this.root, b);
    this.firebasket(b, -1.63, 2.8, -30.21, 1.18);
    this.standard(b, 1.68, 2.8, -29.76, 3.55, 0.66, 0, 1);
    this.standard(b, -1.72, 4.6, -39.58, 4.15, 0.89, 0, -1);
    this.standard(b, -5.41, 9.8, -37.86, 4.26, 0.98, 1, 1);
    this.standard(b, -8.39, 9.8, -40.08, 3.91, 0.81, 1, -1);
    b.bake(kit, this.root, false, false);
  }
  firebasket(b: Batch, x: number, y: number, z: number, h: number) {
    const c = y + h;
    b.box('stone', [x, y + 0.16, z], [0.502, 0.417, 0.526], 0.038, 0xaa9a80);
    b.box('iron', [x, y + 0.315, z], [0.51, 0.07, 0.535], 0.009, 0x977954);
    for (const side of sides)
      b.rod('brass', [x + side * 0.164, y + 0.315, z + 0.254], [x + side * 0.164, y + 0.315, z + 0.28], 0.021, 7);
    b.rod('iron', [x, y + 0.362, z], [x, y + 0.452, z], 0.19, 16, 0xaaa195, 0.682);
    b.rod('iron', [x, y + 0.343, z], [x, c - 0.236, z], 0.113, 10, 0xab9987, 0.796);
    for (const n of [0.365, h - 0.35]) b.rod('brass', [x, y + n, z], [x, y + n + 0.061, z], 0.134, 12);
    b.rod('iron', [x, c - 0.279, z], [x, c - 0.147, z], 0.127, 10, 0xc1ad95, 1.87);
    for (const j of [0, 1])
      b.hoop(j ? 'brass' : 'iron', [x, c - 0.169 + 0.247 * j, z], 0.218 + 0.095 * j, 0.028, [A, 0, 0], 21, 5);
    for (let j = 0; j < 10; j++) {
      const a = (j * TAU) / 10,
        u = Math.sin(a),
        v = Math.cos(a);
      b.rod('iron', [x + u * 0.201, c - 0.196, z + v * 0.201], [x + u * 0.337, c + 0.147, z + v * 0.337], 0.024, 7);
    }
    b.rod('ember', [x, c - 0.144, z], [x, c - 0.068, z], 0.204, 10);
    b.rod('dark', [x, c - 0.049, z], [x, c - 0.023, z], 0.198, 10);
    this.braziers.push(V(x, c - 0.084, z));
  }

  standard(b: Batch, x: number, y: number, z: number, h: number, width: number, row: number, side: number) {
    const size = h * 0.698,
      top = y + h;
    b.box('granite', [x, y + 0.2, z], [0.48, 0.45, 0.51], 0.048, 0xc7c5b8);
    b.box('iron', [x, y + 0.373, z], [0.493, 0.067, 0.52], 0.012);
    b.rod('iron', [x, y + 0.409, z], [x, y + 0.493, z], 0.186, 14, 0x928875, 0.684);
    b.rod('brass', [x, y + 0.489, z], [x, y + 0.518, z], 0.136, 12);
    b.rod('brass', [x, y + 0.903, z], [x, y + 0.942, z], 0.113, 12);
    for (const offset of sides) {
      b.rod('brass', [x + 0.151 * offset, y + 0.373, z + 0.244], [x + 0.151 * offset, y + 0.373, z + 0.27], 0.023, 7);
    }
    b.rod('iron', [x, y + 0.34, z], [x, top + 0.26, z], 0.069, 14, 0xffffff, 0.69);
    b.rod('iron', [x, y + 0.3, z], [x, y + 1, z], 0.108, 10);
    b.rod('brass', [x, top + 0.21, z], [x, top + 0.64, z], 0.11, 6, 0xdfbf85, 0);
    for (const dy of [0, -0.23, -size, -size + 0.22, 0.112]) {
      b.rod('brass', [x, top + dy, z], [x, top + dy + 0.05, z], 0.084, 12);
    }
    const span = side * (width + 0.26);
    b.rod('iron', [x - side * 0.141, top, z], [x + span, top, z], 0.049, 12);
    b.rod('brass', [x + span - side * 0.08, top, z], [x + span + side * 0.085, top, z], 0.071, 10);
    for (let j = 0; j < 5; j++)
      b.hoop(
        'brass',
        [x + side * (0.124 + ((j + 0.16) / 4.32) * width), top - 0.02, z],
        0.073,
        0.014,
        [0, A, 0],
        10,
        5
      );
    const mat = (this.cloth[row] ??= standardCloth(row));
    const flag = makeFlag(mat, width, size, x + z, -span * 0.5);
    flag.mesh.position.set(x + span * 0.5, top - 0.05, z);
    this.flags.push(flag);
    this.root.add(flag.mesh);
  }

  update(t: number, camera: T.Camera, sun: T.DirectionalLight) {
    this.axle.rotation.z = -0.966 * t;
    this.mill.rotation.x = 2.2 - t * 1.28;
    updateFlags(this.flags, t, 0.41 + 0.24 * Math.sin(t * 0.83), camera, sun);
  }
}
