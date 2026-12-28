import * as T from 'three';
import { fixtures } from './fixtures';
import { door, galleryBay, spandrel } from './gallery';
import { bay, endWall, lancet, sequence, Stonework, type Point } from './masonry';

const stone = 0xcac9d1,
  pale = 0xf4f0dc,
  iron = 0x312d2e,
  oak = 0x805c41,
  gold = 0xbf9257;

function tracery(wall: Stonework, edge: Stonework, x: number, z: number) {
  spandrel(wall, x, 6.82, z, 4.13, 5.24, 12.55);
  // Circular lights meet at the spring of the centre lancet.
  function oculus(cx: number, cy: number, radius: number, width: number, sides: number) {
    const p = (j: number, outer: number, face: number): Point => {
      const a = (j * Math.PI * 2) / sides,
        r = radius + width * outer;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a), z + 0.31 + 0.13 * face];
    };
    for (let j = 0; j < sides; j++) {
      edge.face(p(j, 0, 1), p(j, 1, 1), p(j + 1, 1, 1), p(j + 1, 0, 1), pale);
      edge.face(p(j + 1, 0, -1), p(j + 1, 1, -1), p(j, 1, -1), p(j, 0, -1), pale);
      edge.face(p(j, 0, -1), p(j, 0, 1), p(j + 1, 0, 1), p(j + 1, 0, -1), pale);
      edge.face(p(j, 1, 1), p(j, 1, -1), p(j + 1, 1, -1), p(j + 1, 1, 1), pale);
    }
  }
  oculus(x, 8.21, 1.36, 0.156, 24);
  for (let j = 0; j < 4; j++) {
    const a = (j * Math.PI) / 2;
    oculus(x + 0.691 * Math.cos(a), 8.21 + 0.691 * Math.sin(a), 0.556, 0.084, 14);
  }
}

// A gallery, a hammerbeam roof and full-height openings along the valley wall.
export function architecture(group: T.Group, maps: Record<string, T.Texture>) {
  const wall = new Stonework(5),
    edge = new Stonework(3.1),
    wood = new Stonework(3.7),
    ironwork = new Stonework(1);
  const random = sequence(1263);
  const z = -endWall;
  const half = bay * 3.5;
  const flags: Point[] = [],
    lights: Point[] = [];
  const upper = 13.7;
  for (const side of [-1, 1]) {
    wall.block(half * side + 0.46 * side, 7, 0, 1, 15, endWall * 2 + 1, stone, 0.66);
    for (let j = -3; j <= 3; j++) {
      const zz = (j * bay) / 2;
      const xx = (half - 0.8) * side;
      edge.block(xx, 5.5, zz, 1.25, 11, 1.1, pale);
      for (const h of [0.2, 1.6, 5.2, 9.8]) edge.block(xx, h, zz, 1.7, 0.29, 1.5, pale);
      for (const s of [-1, 1]) edge.block(xx - side * 0.587, 3.36, zz + s * 0.411, 0.382, 3.5, 0.234, pale, 0.96);
      if (j % 2 === 0) lights.push([xx - side, 3, zz]);
      if (j < 3) {
        const mid = zz + bay / 4;
        edge.arch(xx + 0.305 * side, 1.7, mid, 1.938, 2.624, 0.25, 0.75, pale, 1.1, 8, true);
        edge.arch(xx + 0.305 * side, 5.36, mid, 1.966, 2.965, 0.335, 0.71, pale, 1.11, 8, true);
        wood.block(xx + 0.23 * side, 4.86, mid, 0.483, 0.226, 4.62, oak);
      }
    }
    for (const h of [1.15, 5.62, 11.24]) edge.block(side * (half - 0.18), h, 0, 1.05, 0.27, 36, pale);
  }
  wall.block(0, 8, endWall + 0.35, 74, 17, 0.9, stone, 0.72);
  wall.block(0, 13.6, z - 0.2, 74, 3, 1.1, stone);
  for (const side of [-1, 1]) {
    wood.block(0, 12.9, side * (endWall - 0.38), 74, 0.56, 0.96, oak);
    edge.block(0, 12.34, side * (endWall - 0.32), 74, 0.24, 1, pale);
    for (const y of [0.21, 1.24, 4.38, 5.2, 9.68]) {
      if (side > 0) edge.block(0, y, endWall - 0.18, 73.2, 0.28, 1, pale, 0.81);
    }
    const a = side * (endWall + 1);
    const b = 0;
    for (let j = -7; j <= 7; j++) {
      const x = (j * bay) / 2;
      wood.face(
        [x - bay / 4, upper, a],
        [x + bay / 4, upper, a],
        [x + bay / 4, upper + 6.6, b],
        [x - bay / 4, upper + 6.6, b],
        oak,
        0.45
      );
    }
    for (let j = 1; j <= 6; j++) {
      wood.block(0, upper + (6.6 * j) / 6 - 0.45, a * (1 - j / 6), 74, 0.5, 0.44, oak, 0.77);
    }
  }

  // Staggered footings and small bronze rings break up the long colonnade.
  for (let i = -4; i < 4; i++) {
    const x = (i + 0.5) * bay;
    for (const side of [-1, 1]) {
      const q = side * (endWall - 0.77);
      wall.block(x, 6, q, 1.86, 12.2, 2.65, stone, 0.79);
      for (const [height, w, h] of [
        [0.41, 2.66, 0.89],
        [1, 2.28, 0.3],
        [1.22, 2.06, 0.19],
        [4.4, 2.3, 0.26],
        [6.54, 2.14, 0.2],
        [6.82, 2.39, 0.39],
        [7.08, 2.44, 0.15],
        [10.72, 2.26, 0.33],
        [11.3, 2.55, 0.75],
        [11.83, 2.78, 0.18]
      ]) {
        edge.block(x, height, q, w, h, w + 0.88, pale, 0.83);
      }
      for (const s of [-1, 1]) {
        edge.taper(x + s * 0.69, 1.17, q - side * 1.328, 0.298, 0.257, 5.46, pale, 1.243, 8, false);
        edge.block(x + s * 0.48, 4.03, q - side * 1.32, 0.13, 5.1, 0.2, pale, 0.68);
        for (const h of [1.55, 4.44, 6.48]) {
          ironwork.taper(x + s * 0.69, h - 0.052, q - side * 1.328, 0.321, 0.315, 0.104, gold, 0.89, 8, false);
        }
        edge.taper(x + s * 0.69, 1.26, q - side * 1.328, 0.394, 0.296, 0.29, pale, 1.07, 8, false);
        edge.taper(x + s * 0.69, 6.23, q - side * 1.328, 0.262, 0.387, 0.314, pale, 0.99, 8, false);
      }
      edge.block(x, 0.112, q, 2.832, 0.25, 3.61, pale, 0.68);
      edge.block(x, 0.812, q, 2.71, 0.121, 3.601, pale, 1.093);
      edge.block(x, 1.181, q, 2.33, 0.082, 3.234, pale, 1.18);
      edge.block(x, 4.211, q, 2.147, 0.152, 3.013, pale, 0.71);
      const stand = q - side * 1.74;
      if (side < 0) {
        flags.push([x, 8.04, stand]);
        wood.block(x, 8.15, stand, 2.49, 0.12, 0.14, oak);
        for (const s of [-1, 1]) ironwork.block(x + s * 1.21, 8.15, stand, 0.13, 0.23, 0.22, gold, 1.6);
        for (const s of [-1, 1])
          ironwork.beam([x + s * 0.992, 8.15, stand], [x + s * 0.773, 8.883, stand - 0.559], 0.059, 0.069, iron);
      }
      lights.push([x, 2.69, stand]);
      wood.beam([x, 10, q], [x, 16.9, side * 7.8], 0.58, 0.52, oak);
      wood.beam([x, 12.91, q], [x, 19.99, 0], 0.5, 0.63, oak);
      wood.block(x, 12.91, side * 14.8, 0.82, 0.59, 5.6, oak);
      wood.block(x, 14.2, side * 12.36, 0.35, 4.98, 0.43, oak);
      for (const h of [10.53, 10.99]) ironwork.block(x, h, side * 16.05, 0.94, 0.12, 0.34, iron);
    }
    wood.block(x, 15.7, 0, 0.54, 0.47, 20.6, oak);
    wood.block(x, 17.7, 0, 0.35, 5.1, 0.48, oak);
    for (const s of [-1, 1]) wood.beam([x, 15.56, 0], [x, 17.55, s * 4.6], 0.35, 0.35, oak);
  }

  for (let i = -3; i <= 3; i++) {
    const x = i * bay;
    tracery(wall, edge, x, z);
    edge.arch(x, 6.82, z, 4.13, 5.24, 0.68, 1.9, pale);
    edge.arch(x, 6.82, z + 0.51, 3.99, 5.16, 0.18, 1.25, pale, 1.19);
    edge.arch(x, 6.82, z + 0.84, 4.33, 5.59, 0.17, 0.91, pale, 0.85);
    edge.arch(x, 6.82, z + 0.33, 1.87, 4.35, 0.23, 0.57, pale);
    edge.block(x, 11.66, z + 0.33, 0.149, 1.011, 0.249, pale);
    for (const side of [-1, 1]) {
      const post = x + side * 2;
      edge.block(post, 3.44, z + 0.33, 0.33, 6.88, 0.62, pale);
      edge.block(post, 0.47, z + 0.33, 0.63, 0.96, 0.92, pale);
      for (const h of [1, 4.5, 6.73]) edge.block(post, h, z + 0.32, 0.56, 0.17, 0.89, pale);
      edge.arch(x + side * 3, 6.82, z + 0.27, 0.9, 2.38, 0.19, 0.55, pale, 1, 8);
      edge.block(x + side * 3, 9.53, z + 0.27, 0.136, 0.64, 0.249, pale);
      edge.block(x + side * 4.093, 5.78, z + 0.09, 0.336, 2.48, 0.82, pale, 0.96);
      wall.block(x + side * 3, 0.45, z + 0.08, 2.08, 1, 1.04, stone);
      edge.block(x + side * 3, 1, z + 0.08, 2.17, 0.16, 1.19, pale);
      edge.block(x + side * 3.2, 4.61, z + 0.08, 2.65, 0.156, 0.49, pale);
      edge.block(x + side * 4.146, 4.63, z + 0.09, 0.49, 0.29, 0.87, pale);
      edge.block(post, 2.74, z + 0.67, 0.109, 3.37, 0.159, pale, 1.29);
      for (const y of [1.14, 3.946]) edge.block(post, y, z + 0.45, 0.46, 0.141, 0.675, pale, 0.82);
      // The lower leaves are open against the stone jambs.
      const open = side * (1.19 + 0.85 * random());
      const xx = post - side * 0.91 * Math.cos(open),
        zz = z + 0.58 + side * 0.91 * Math.sin(open);
      door(wood, ironwork, xx, zz, side, open);
    }
    edge.block(x, 4.1, z + 0.2, 4.0, 0.22, 0.84, pale);
    edge.block(x, 4.235, z + 0.35, 3.87, 0.078, 0.732, pale, 1.27);
    edge.block(x, 4.072, z + 0.371, 3.66, 0.085, 0.566, pale, 0.76);
    edge.arch(x, 4.16, z + 0.36, 1.78, 2.47, 0.17, 0.32, pale, 0.94);
    const fan = lancet(1.78, 2.47, 0.048);
    for (const side of [-1, 1]) {
      for (const t of [0.27, 0.65]) {
        edge.beam([x, 4.22, z + 0.36], fan(t, side, x, 4.16, z + 0.36), 0.069, 0.087, pale);
      }
    }
    edge.block(x, 4.35, z + 0.361, 0.331, 0.231, 0.364, pale, 1.2);
    // A recessed upper gallery beyond the floor below.
    edge.arch(x, 5.7, endWall - 0.63, 3.96, 4.96, 0.5, 1.21, pale);
    wood.block(x, 10.21, endWall - 1.43, 2.49, 0.12, 0.14, oak);
    flags.push([x, 10.11, endWall - 1.43]);
    wood.block(x, 5.1, endWall - 1.86, 10.4, 0.44, 3.71, oak);
    wood.block(x, 6.44, endWall - 3.61, 10.4, 0.18, 0.22, oak);
    wood.block(x, 5.39, endWall - 3.61, 10.4, 0.14, 0.2, oak);
    for (let j = -10; j <= 10; j++) {
      const width = j % 5 === 0 ? 0.21 : 0.09;
      wood.block(x + j * 0.49, 5.99, endWall - 3.61, width, 1.16, width, oak, 1.26);
    }
    galleryBay(wall, edge, wood, ironwork, x, i % 2 !== 0);
    for (const side of [-1, 1]) lights.push([x + side * 2.46, 2.44, endWall - 1.19]);
  }

  fixtures(wall, edge, wood, ironwork, lights, flags);
  const surfaces = [
    [wall, maps['granite-low'], 'Granite masonry'],
    [edge, maps['stone-low'], 'Carved arches'],
    [wood, maps.timber, 'Timberwork'],
    [ironwork, null, 'Iron and brass']
  ] as const;
  const materials = surfaces.map(([builder, map, name]) => {
    const material = new T.MeshBasicMaterial({ map, vertexColors: true, side: T.DoubleSide });
    const mesh = new T.Mesh(builder.make(), material);
    mesh.name = name;
    // Draw the back wall last so the foreground masks its lighting work.
    mesh.renderOrder = builder === wall ? 28 : builder === edge ? 27 : builder === wood ? 26 : 25;
    group.add(mesh);
    return material;
  });
  return { materials, flags, lights };
}
