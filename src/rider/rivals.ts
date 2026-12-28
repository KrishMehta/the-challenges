import { Color, type BufferGeometry, type SkinnedMesh } from 'three';

import { absent, duelist, heavy, wrestler } from '../game/fighters';
import { clamp, ease, mix } from '../game/frame';

const cuts = [
  // Jaw width, face length, temple width, nose width, bridge and brow slant.
  [1.15, 0.943, 1.06, 1.24, -0.005, 0.002], // Bram
  [1.081, 0.972, 0.993, 0.86, -0.004, 0.005], // Nessa
  [1.11, 1.015, 0.983, 1.19, 0.004, -0.002], // Calder
  [0.97, 1.055, 1.041, 0.903, -0.005, 0.004] // Ellis
];
const accents = [0x583733, 0x40504d, 0x515040, 0x414759].map(hex => new Color(hex).multiplyScalar(5.1));
const eyes = [0x7c542b, 0x836334, 0x5a4638, 0x85ac9c].map(hex => new Color(hex));

const expressions = [0.107, 0.222, 0.159, 0.093];

export const squint = (id: number): number | undefined => expressions[id - heavy];

export function bindings(geo: BufferGeometry, id: number) {
  const { uv, position, color } = geo.attributes;
  const dye = accents[id - heavy];
  for (let i = 0; i < position.count; i++) {
    if (uv.getX(i) < 0.5 || uv.getX(i) > 0.75 || uv.getY(i) > 0.25 || Math.abs(position.getX(i)) < 0.18) continue;
    const level = color.getX(i);
    color.setXYZ(i, clamp(dye.r * level), clamp(dye.g * level), clamp(dye.b * level));
  }
}

function haircut(geo: BufferGeometry, id: number, head: number) {
  const { position: p, uv, color, skinIndex, skinWeight } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const scalp = uv.getX(i) > 0.75;
    const level = color.getX(i);
    if (id === duelist) {
      if (uv.getX(i) < 0.625) {
        // Gather the crown into a high knot. The plaited ends tuck
        // into the base while the outer twists run over the crest.
        skinIndex.setXYZW(i, head, 0, 0, 0);
        skinWeight.setXYZW(i, 1, 0, 0, 0);
        const knot = ease(1.54, 1.695, y);
        const twist = 0.19 + (1 - knot) * 1.83;
        const c = Math.cos(twist), s = Math.sin(twist);
        const w = (0.16 + 0.51 * knot) * (uv.getX(i) > 0.35 ? 0.77 : 1);
        p.setXYZ(
          i,
          w * (c * x - s * z),
          1.758 + (y - 1.65) * 0.44 - 0.161 * Math.abs(z),
          0.004 + w * (s * x + c * z) * 0.85
        );
        const shade = level * 3.15;
        color.setXYZ(i, shade, shade * 0.463, shade * 0.292);
      } else {
        const shade = scalp ? 0.009 + 0.015 * ease(1.624, 1.757, y) : level;
        color.setXYZ(i, shade, shade * 0.53, shade * 0.34);
        p.setY(i, y - 0.003 * ease(-0.064, -0.119, z));
      }
    }
    if (id === wrestler) {
      const tip = ease(1.661, 1.725, y);
      const shade = clamp(level * (0.63 + 2.68 * tip));
      color.setXYZ(i, shade, shade * 0.714, shade * 0.425);
      if (!scalp) p.setXYZ(i, x + 0.013 * tip, y + 0.007 * tip, z + 0.005 * tip);
    }
    if (id === absent) {
      // Roll the longer copper curls back from the brow and into a
      // side part. Keep the scalp in place behind the raised locks.
      const forelock = ease(1.581, 1.682, y) * ease(0.034, -0.121, z);
      const length = ease(1.642, 1.761, y);
      const side = ease(0.054, 0.117, Math.abs(x));
      const tip = scalp ? 0 : ease(0.081, 0.698, uv.getY(i));
      const dye = level * (1 + 2.83 * tip + 5.9 * length);
      color.setXYZ(i, clamp(dye), clamp(dye * 0.398), clamp(dye * 0.155));
      const turn = (scalp ? 0.03 : 0.347) * forelock;
      const c = Math.cos(turn), s = Math.sin(turn);
      p.setXYZ(
        i,
        x * (1 - (scalp ? 0.051 : 0.139) * side) - 0.007 * length,
        1.654 + c * (y - 1.654) - s * (z + 0.034) - 0.002 * length,
        -0.034 + s * (y - 1.654) + c * (z + 0.034)
      );
    }
  }
}

// Refit the supplied topology on a private copy, including the lids and
// lashes. A full-width horizontal band keeps the eye sockets registered.
export function refit(node: SkinnedMesh, id: number) {
  const [jaw, height, brow, bridge, depth, slope] = cuts[id - heavy];
  const geo = node.geometry.clone();
  const { position: p, uv, color } = geo.attributes;
  const hair = node.name === 'Hair';
  const browHair = node.name === 'Brow';
  if (hair && id !== heavy) haircut(geo, id, node.skeleton.bones.findIndex(bone => bone.name === 'Head'));
  const dye = new Color([0x5b3220, 0x49271a, 0x978891, 0xab5a32][id - heavy]).multiplyScalar(id === heavy ? 1.25 : 3.13);
  const tone = new Color([0xe2b49c, 0xe6e2d9, 0xf4decf, 0xf6ede0][id - heavy]);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const t = ease(1.474, 1.571, y);
    const width = mix(jaw, brow, ease(1.56, 1.638, y));
    const nose =
      (1 - ease(0.01, 0.026, Math.abs(x))) *
      ease(-0.125, -0.143, z) *
      ease(1.571, 1.602, y) *
      (1 - ease(1.619, 1.644, y));
    const browLine = browHair ? ease(1.603, 1.643, y) : 0;
    p.setXYZ(
      i,
      x * (1 + t * (width - 1) + (bridge - 1) * nose),
      y + (y - 1.599) * (height - 1) * t + slope * browLine * (ease(0.012, 0.045, Math.abs(x)) - 0.45),
      z * (1 + (1 - width) * 0.37 * t) + nose * depth
    );
    if (node.name === 'Eyes') {
      const u = uv.getX(i),
        v = uv.getY(i);
      const centre = u < v ? 0.291 : 0.709;
      const iris = 1 - ease(0.108, 0.131, Math.hypot(u - centre, v + centre - 1));
      const tint = eyes[id - heavy];
      color.setXYZ(
        i,
        clamp(color.getX(i) * mix(1, tint.r * 2.1, iris)),
        clamp(color.getY(i) * mix(1, tint.g * 2.7, iris)),
        clamp(color.getZ(i) * mix(1, tint.b * 4.1, iris))
      );
    } else if (browHair || (hair && id === heavy) || node.name === 'Face') {
      const tint = node.name === 'Face' ? tone : dye;
      color.setXYZ(i, clamp(color.getX(i) * tint.r), clamp(color.getY(i) * tint.g), clamp(color.getZ(i) * tint.b));
    }
  }
  node.geometry = geo;
}
