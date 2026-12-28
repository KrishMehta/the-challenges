import { endWall, lancet, sequence, type Point, type Stonework } from './masonry';

const pale = 0xf4f0dc,
  oak = 0xad805b,
  iron = 0x242428,
  brass = 0xa47b4c;

export function spandrel(wall: Stonework, x: number, y: number, z: number, span: number, rise: number, cap: number) {
  const cut = lancet(span, rise, 0.16);
  for (const side of [-1, 1]) {
    for (let j = 0; j < 12; j++) {
      const a = cut((j + Number(side * z < 0)) / 12, side, x, y, z);
      const b = cut((j + Number(side * z > 0)) / 12, side, x, y, z);
      wall.face(a, b, [b[0], cap, z], [a[0], cap, z], 0xcac9d1, 0.8, true);
    }
  }
}

// Riveted oak doors. Open leaves need both faces finished since the camera
// can see through a neighbouring bay. Keep thin metalwork in one flat layer.
export function door(wood: Stonework, metal: Stonework, x: number, z: number, side: number, yaw = 0) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const w = yaw ? 0.91 : 1.066;
  const depth = yaw ? 0.074 : 0.28;
  const height = yaw ? 3.98 : 4.19;
  wood.block(x, 0.5 * height - 0.03, z, 2 * w, height, 2 * depth, oak, 0.88, yaw);
  for (const face of yaw ? [-1, 1] : [-1]) {
    const p = (u: number, h: number, f: number): Point => [
      x + u * c + face * (depth + f) * s,
      h,
      z - u * s + face * (depth + f) * c
    ];
    const strip = (u: number, y: number, dx: number, dy: number, f: number, hue: number) => {
      metal.face(p(u - dx, y - dy, f), p(u + dx, y - dy, f), p(u + dx, y + dy, f), p(u - dx, y + dy, f), hue);
    };
    for (let i = -2; i <= 2; i++) strip((w * i) / 3, 0.5 * height - 0.03, 0.01, 0.5 * height, 0.004, 0x1c1614);
    for (const a of [-1, 1]) strip(a * (w - 0.07), 0.5 * height - 0.03, 0.058, 0.5 * height - 0.01, 0.011, iron);
    for (const h of [0.22, 1.09, 2.86, 3.74]) {
      strip(0, h, w, 0.083, 0.015, iron);
      for (const u of [-w + 0.07, 0, w - 0.07]) strip(u, h, 0.029, 0.029, 0.025, brass);
    }
    const handle = -side * (w - 0.216);
    const plate = p(handle, 1.49, 0.036);
    const q = p(handle, 1.49, 0.115);
    metal.block(...plate, 0.148, 0.429, 0.062, iron, 1, yaw);
    metal.block(...q, 0.039, 0.24, 0.049, brass, 1.22, yaw);
    for (const i of [-1, 1])
      metal.block(
        q[0] - 0.036 * s * face,
        q[1] + i * 0.133,
        q[2] - 0.036 * c * face,
        0.057,
        0.057,
        0.128,
        brass,
        1.41,
        yaw
      );
  }
}

function equipment(wood: Stonework, metal: Stonework, x: number) {
  const random = sequence(1704 + Math.abs(Math.trunc(13 * x)));
  const z = endWall - 0.91;
  wood.block(x, 1.97, z + 0.164, 4.37, 4.01, 0.139, 0x281917);
  for (const level of [0.21, 1.37, 2.84]) wood.block(x, level, z - 0.031, 3.87, 0.16, 0.32, oak);
  for (const side of [-1, 1]) wood.block(x + side * 1.77, 1.5, z, 0.14, 2.82, 0.26, oak);
  // A row of weighted striking bags hung from the rack, with staffs and
  // spare guards stored in the other half of each recess.
  const dir = Math.sign(x);
  for (let j = 0; j < 3; j++) {
    const xx = x + dir * (0.29 + 0.564 * j);
    const h = 0.54 + 0.35 * random();
    const hide = [0x966047, 0x62504f, 0x864f35][j];
    const bagZ = z - 0.456;
    for (const s of [-1, 1]) metal.beam([xx + 0.14 * s, h + 0.88, bagZ], [xx, 2.8, z - 0.15], 0.026, 0.026, 0x685438);
    wood.taper(xx, h, bagZ, 0.148, 0.219, 0.081, hide, 1.1, 9, false);
    wood.taper(xx, h + 0.081, bagZ, 0.219, 0.227, 0.69, hide, 1.26, 9, false);
    wood.taper(xx, h + 0.771, bagZ, 0.227, 0.155, 0.108, hide, 1.23, 9);
    for (const y of [h + 0.091, h + 0.702]) metal.taper(xx, y, bagZ, 0.233, 0.233, 0.049, 0x69472d, 1.09, 9, false);
  }
  for (let j = 0; j < 8; j++) {
    const xx = x - dir * (0.18 + j * 0.19);
    const top: Point = [xx + 0.19 * random() - 0.095, 1.98 + random() * 0.71, z - 0.226];
    wood.beam([xx, 0.19, z - 0.44], top, 0.079, 0.079, 0xeac393, 1.61);
    metal.taper(...top, 0.045, 0.032, 0.092, brass);
    const grip: Point = [xx, 0.19, z - 0.44];
    metal.beam(grip, [xx + 0.3 * (top[0] - xx), 0.19 + 0.3 * (top[1] - 0.19), z - 0.376], 0.091, 0.091, 0x624135);
  }
}

export function galleryBay(
  wall: Stonework,
  edge: Stonework,
  wood: Stonework,
  metal: Stonework,
  x: number,
  storage: boolean
) {
  const z = endWall - 0.972;
  if (storage) equipment(wood, metal, x);
  for (const side of [-1, 1]) {
    if (!storage) door(wood, metal, x + side * 1.076, endWall - 0.42, side);
    edge.block(x + side * 2.37, 2.16, endWall - 0.4, 0.614, 4.39, 1.08, pale);
    edge.block(x + side * 2.087, 0.951, z, 0.134, 1.986, 0.244, pale, 1.12);
    for (const h of [0.14, 1.93]) edge.block(x + side * 2.23, h, z, 0.504, 0.183, 0.309, pale);
    wood.block(x + side * 3.43, 2.46, endWall - 0.93, 0.56, 4.96, 0.46, oak, 0.82);
    wood.beam([x + side * 3.43, 3.19, endWall - 0.95], [x + side * 3.43, 5.12, endWall - 3.09], 0.25, 0.29, oak);
    for (const h of [0.18, 3.38, 4.69]) metal.block(x + side * 3.43, h, endWall - 0.93, 0.62, 0.135, 0.499, iron);
  }
  spandrel(wall, x, 1.93, z, 2.04, 2.11, 4.33);
  edge.arch(x, 1.93, z, 2.04, 2.11, 0.298, 0.41, pale, 1.02, 10);
  const key = (s: number, f: number, b: number): Point => [
    x + s * (0.11 + 0.052 * b),
    3.982 + 0.371 * b,
    z - 0.225 + f * 0.08
  ];
  edge.prism(
    key(-1, 1, 0),
    key(1, 1, 0),
    key(1, 1, 1),
    key(-1, 1, 1),
    key(-1, -1, 0),
    key(1, -1, 0),
    key(1, -1, 1),
    key(-1, -1, 1),
    pale,
    1.43
  );
  metal.block(x, 4.155, z - 0.32, 0.098, 0.098, 0.052, brass, 1.28);
}
