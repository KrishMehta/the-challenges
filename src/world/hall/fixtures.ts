import { type Stonework, type Point, sequence, bay, endWall } from './masonry';

const brass = 0xb28348,
  iron = 0x221f20,
  oak = 0x89634c,
  dusk = 0x46414b;

function sconces(metal: Stonework, flames: Point[]) {
  for (const [x, y, z] of flames) {
    const side = Math.abs(x) > 33.9 && Math.abs(z) < 14;
    const nx = side ? Math.sign(x) : 0,
      nz = side ? 0 : Math.sign(z);
    metal.beam([x + 0.64 * nx, y - 0.51, z + 0.64 * nz], [x, y - 0.21, z], 0.083, 0.094, iron);
    metal.taper(x, y - 0.27, z, 0.054, 0.188, 0.17, iron);
    metal.taper(x, y - 0.143, z, 0.19, 0.19, 0.045, brass, 1.41);
    for (let j = 0; j < 4; j++) {
      const a = (j * Math.PI) / 2 + 0.785;
      const dx = 0.152 * Math.cos(a),
        dz = 0.152 * Math.sin(a);
      metal.block(x + dx, y + 0.053, z + dz, 0.021, 0.306, 0.019, iron);
    }
    metal.taper(x, y + 0.189, z, 0.189, 0.205, 0.035, brass, 1.41);
    metal.taper(x, y + 0.224, z, 0.194, 0.061, 0.133, iron);
    metal.taper(x, y + 0.357, z, 0.047, 0, 0.097, brass, 1.63);
  }
}

function wheel(metal: Stonework, lights: Point[], x: number, y: number, z: number) {
  metal.taper(x, y, z, 0.945, 0.958, 0.15, iron, 1, 16, false);
  metal.taper(x, y + 0.14, z, 0.963, 0.967, 0.026, brass, 1.6, 16, false);
  metal.taper(x, y - 0.011, z, 0.961, 0.956, 0.027, brass, 1.6, 16, false);
  for (let n = 0; n < 8; n++) {
    const a = n * Math.PI * 0.25,
      xx = x + 0.924 * Math.cos(a),
      zz = z + 0.924 * Math.sin(a);
    if (n % 2 === 0) metal.beam([xx, y + 0.11, zz], [x, y + 1.9, z], 0.026, 0.026, iron);
    metal.taper(xx, y + 0.16, zz, 0.082, 0.12, 0.076, iron, 1, 6);
    metal.taper(xx, y + 0.235, zz, 0.047, 0.046, 0.163, 0xe6cc9d, 1.88, 6);
    lights.push([xx, y + 0.449, zz]);
  }
  metal.taper(x, y + 1.8, z, 0.105, 0.082, 0.25, brass, 1.7);
  metal.beam([x, y + 2.03, z], [x, 16.8, z], 0.051, 0.051, iron);
}

function storage(wood: Stonework, metal: Stonework) {
  const random = sequence(2387);
  for (const side of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      const x = i * bay + side * 3.8,
        z = endWall - 2.35;
      if (i % 2 === 0 && side === 1) {
        // Buckets and stacks of wrapped pads.
        for (let j = 0; j < 3; j++) {
          metal.block(x + 0.1 * j, 0.112 + j * 0.221, z, 0.85, 0.222, 0.6, dusk, 1.3, 0.15 * sin(j * 5));
          for (const s of [-1, 1])
            metal.block(x + 0.1 * j + s * 0.27, 0.112 + j * 0.221, z, 0.054, 0.232, 0.633, 0x664936, 1.7);
        }
        wood.taper(x - 0.83, -0.04, z, 0.18, 0.24, 0.392, oak);
        for (const y of [0.04, 0.29]) metal.taper(x - 0.83, y, z, 0.245, 0.243, 0.039, iron);
        continue;
      }
      for (const s of [-1, 1]) {
        wood.block(x + s * 0.83, 0.55, z, 0.095, 1.18, 0.084, oak);
        wood.block(x + s * 0.83, 0.04, z, 0.118, 0.11, 0.57, oak);
      }
      for (const y of [0.17, 1.03]) wood.block(x, y, z, 1.9, 0.121, 0.15, oak);
      for (let j = -3; j <= 3; j++) {
        if (random() < 0.2) continue;
        const xx = x + j * 0.218,
          h = 0.71 + random() * 0.42,
          tip = xx + 0.16 * (random() - 0.5);
        const point: Point = [tip, h + 0.39, z - 0.14];
        wood.beam([xx, 0, z + 0.19], point, 0.068, 0.071, 0xe1bf94, 1.49);
        metal.block(tip, h + 0.191, z - 0.081, 0.196, 0.044, 0.061, brass, 1.3);
        metal.taper(tip, h + 0.38, z - 0.14, 0.049, 0.046, 0.039, iron);
      }
    }
    for (let j = -2; j <= 2; j++) {
      // A low oak bench on each landing. Cloth, satchels and rolled wraps.
      const x = side * 34.15,
        z = j * bay * 0.56;
      for (const s of [-1, 1]) {
        wood.block(x, 0.17, z + s * 1.29, 0.47, 0.4, 0.16, oak);
        wood.block(x + s * 0.154, 0.42, z, 0.285, 0.117, 3.54, 0xc19369);
      }
      if (Math.abs(j) % 2 === 1) continue;
      const k = 0.96 * random() - 0.42;
      metal.block(x, 0.657, z + k, 0.37, 0.372, 0.64, 0x654438, 1.3, 0.1);
      metal.block(x, 0.714, z + k, 0.39, 0.173, 0.65, 0x7d5246, 1.45, 0.1);
      metal.block(x, 0.749, z + k, 0.433, 0.028, 0.156, brass, 1.7);
      metal.taper(x, 0.479, z + k + 0.61, 0.093, 0.103, 0.133, 0xc6b592, 1.26);
      metal.taper(x, 0.614, z + k + 0.61, 0.059, 0.051, 0.053, 0xd4c5a3, 1.44);
    }
  }
  // Keep the low chalk benches clear of Violet’s route to the mat.
  for (const side of [-1, 1])
    for (const i of [-2, -1, 1, 2]) {
      const x = i * bay,
        z = side * 5.14;
      for (const s of [-1, 1]) {
        wood.block(x + s * 1.17, 0.157, z, 0.136, 0.417, 0.4, oak);
        wood.block(x, 0.42, z + s * 0.132, 2.74, 0.103, 0.243, 0xbd9468);
      }
      wood.block(x, 0.184, z, 2.47, 0.114, 0.11, oak);
      if (i * side > 0) {
        for (let j = 0; j < 3; j++) {
          metal.block(x + 0.77, 0.529 + 0.094 * j, z, 0.57, 0.092, 0.32, j === 2 ? 0xb8a581 : dusk, 1, 0.07 * j);
        }
      }
      const k = random() - 0.81;
      metal.taper(x + k, 0.477, z, 0.071, 0.078, 0.163, dusk, 1.27, 10);
      metal.taper(x + k, 0.636, z, 0.078, 0.041, 0.069, 0x7d5b3d, 1.37);
      metal.taper(x + k, 0.709, z, 0.049, 0.043, 0.106, 0x655141, 1.32);
      metal.taper(x + k, 0.81, z, 0.04, 0.04, 0.047, brass, 1.6);
      metal.taper(x + k + 0.256, 0.467, z, 0.133, 0.16, 0.098, 0xb29376, 1.76);
    }
}

const { sin } = Math;

function parapet(stone: Stonework, metal: Stonework) {
  const z = -22.3;
  stone.block(0, -0.21, z + 1.81, 79, 0.24, 6.9, 0xcac9ce, 2.1);
  stone.block(0, 0.263, z, 81, 0.58, 0.82, 0xc4bfae, 1.79);
  stone.block(0, 0.55, z, 81, 0.117, 0.96, 0xffffff, 2.5);
  for (let i = -22; i <= 22; i++) {
    const x = i * 1.76;
    stone.block(x, 0.83, z, 0.95, 0.49, 0.84, 0xd6d5d3, 1.89);
    stone.block(x, 1.09, z, 1.02, 0.079, 0.944, 0xd6d5d3, 2.67);
  }
  // Stagger the academy towers down the far side of the parapet. The high
  // roofs leave the peak between the central doors visible at aisle level.
  for (const [x, zz, y] of [
    [-25, -37, 2.3],
    [-11, -42, 4.1],
    [-5.8, -68, 1.17],
    [6.4, -61, 1.45],
    [15, -36, 1.43],
    [33, -46, 3.6]
  ]) {
    stone.taper(x, -3, zz, 2.44, 2.21, y + 3, 0xadb0b8, 1.2, 14, false);
    stone.taper(x, y, zz, 2.22, 2.49, 0.61, 0xbaada4, 1.45, 14, false);
    stone.taper(x, y + 0.61, zz, 2.48, 2.45, 0.21, 0xbdb8b2, 1.86, 14, false);
    metal.taper(x, y + 0.82, zz, 2.9, 1.9, 0.96, 0x334153, 0.86, 14, false);
    metal.taper(x, y + 1.78, zz, 2.01, 2.01, 0.129, 0x9f875c, 1.14, 14, false);
    metal.taper(x, y + 1.909, zz, 1.9, 0.065, 4.53, 0x283248, 1, 14, false);
    metal.taper(x, y + 6.38, zz, 0.222, 0.108, 0.479, brass, 1.69, 9, false);
    metal.taper(x, y + 6.77, zz, 0.089, 0, 1.37, brass, 1.5);
    for (let j = -4; j <= 4; j++) {
      const a = (j * Math.PI) / 7;
      const point = (radius: number, h: number): Point => [x + radius * sin(a), y + h, zz + radius * Math.cos(a)];
      metal.beam(point(1.94, 1.9), point(0.063, 6.35), 0.061, 0.076, 0x918169);
      stone.block(...point(2.368, 0.27), 0.301, 0.699, 0.33, 0xc2bdae, 1.37, a);
      metal.block(...point(2.241, -0.79), 0.317, 1.068, 0.084, 0x151823, 0.74, a);
      if ((j + Math.trunc(x)) % 3 !== 0) metal.block(...point(2.29, -0.775), 0.197, 0.863, 0.037, 0xfda351, 1.81, a);
    }
  }
}

export function fixtures(
  wall: Stonework,
  edge: Stonework,
  wood: Stonework,
  metal: Stonework,
  lights: Point[],
  flags: Point[]
) {
  sconces(metal, lights);
  storage(wood, metal);
  parapet(wall, metal);
  for (const side of [-1, 1]) {
    for (const x of [-15.6, 5.2, 26]) wheel(metal, lights, x * side, 5.95, 11.54 * side);
    for (const z of [-12.99, -7.8, -2.6, 2.6, 7.8, 12.99]) {
      const y = 9.35 + 0.686 * Math.cos(((z - 2.6) * Math.PI) / 5.2);
      flags.push([side * 35.29, y, z]);
      wood.block(side * 35.29, y + 0.098, z, 0.14, 0.16, 2.86, oak);
      for (const s of [-1, 1]) {
        metal.block(side * 35.29, y + 0.098, z + 1.421 * s, 0.232, 0.266, 0.107, brass);
        wood.beam(
          [side * 35.29, y + 0.092, z + 1.164 * s],
          [side * 36.338, y + 0.68, z + 1.164 * s],
          0.072,
          0.087,
          oak
        );
      }
    }
  }
  for (const x of [-26, -15.6, -5.2, 5.2, 15.6, 26]) {
    edge.block(x, 6.627, 14.18, 0.27, 0.42, 0.29, 0xaa9983);
    flags.push([x, 6.47, 13.97]);
    wood.block(x, 6.53, 14.02, 2.19, 0.106, 0.18, oak);
  }
}
