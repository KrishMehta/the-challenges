import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function forge() {
  const parts: T.BufferGeometry[] = [];
  const add = (piece: T.BufferGeometry, y: number, color: number) => {
    const geometry = piece.index ? piece.toNonIndexed() : piece;
    geometry.translate(0, y, 0);
    const n = geometry.getAttribute('position').count;
    const colors = new Float32Array(3 * n),
      tone = new T.Color(color);
    for (let i = 0; i < n; i++) tone.toArray(colors, i * 3);
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
    geometry.deleteAttribute('uv');
    parts.push(geometry);
  };
  const edge = new T.CylinderGeometry(0.002, 0.026, 0.231, 4, 1, false).scale(1, 1, 0.34);
  edge.computeVertexNormals();
  add(edge, 0.2, 0xcad7db);
  add(new T.CylinderGeometry(0.026, 0.021, 0.022, 4).scale(1, 1, 0.33), 0.079, 0x71838d);
  add(new T.CylinderGeometry(0.015, 0.013, 0.141, 10), -0.007, 0x2b2023);
  for (let i = -4; i < 5; i++) add(new T.CylinderGeometry(0.0154, 0.0154, 0.006, 10), i * 0.014, 0x6c4831);
  add(new T.BoxGeometry(0.119, 0.013, 0.026), 0.067, 0xb29569);
  for (const h of [-0.075, 0.055]) add(new T.CylinderGeometry(0.02, 0.017, 0.015, 10), h, 0xc9ac78);
  add(new T.IcosahedronGeometry(0.021, 1), -0.093, 0x777371);
  return mergeGeometries(parts);
}

const metal = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.41, roughness: 0.295, side: T.DoubleSide });
const geometry = forge();
export function dagger() {
  const result = new T.Mesh(geometry, metal);
  result.castShadow = true;
  return result;
}
