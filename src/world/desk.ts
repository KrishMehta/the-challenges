import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { v } from '../game/frame';
import { pages } from './folio';
import { sequence } from './hall/masonry';

export const surface = 0.958;
export const candle = v(0.218, surface + 0.229, -0.167);
type Finish = T.Material;

export function bronze() {
  return new T.MeshStandardMaterial({ color: 0xeabe75, metalness: 0.68, roughness: 0.32 });
}

// Bake the cabinet, brasswork and writing implements into one draw per finish.
export function workshop() {
  const assemblies = new Map<Finish, T.BufferGeometry[]>();
  let joint = new T.Matrix4();
  function pivot(x = 0, y = 0, z = 0, yaw = 0) {
    joint.makeRotationY(yaw).setPosition(x, y, z);
  }
  function part(geometry: T.BufferGeometry, mat: Finish, x = 0, y = 0, z = 0) {
    geometry.translate(x, y, z).applyMatrix4(joint);
    if (!assemblies.has(mat)) assemblies.set(mat, []);
    assemblies.get(mat)!.push(geometry.index ? geometry.toNonIndexed() : geometry);
  }
  function box(mat: Finish, x: number, y: number, z: number, w: number, h: number, d: number, r = 0) {
    part(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), mat, x, y, z);
  }
  function turned(mat: Finish, x: number, y: number, z: number, profile: number[][], segments = 24) {
    part(
      new T.LatheGeometry(
        profile.map(([u, w]) => new T.Vector2(u, w)),
        segments
      ),
      mat,
      x,
      y,
      z
    );
  }
  function rod(mat: Finish, from: T.Vector3, to: T.Vector3, radius: number, tip = radius) {
    const delta = to.clone().sub(from);
    const m = new T.Matrix4().makeRotationFromQuaternion(
      new T.Quaternion().setFromUnitVectors(v(0, 1), delta.clone().normalize())
    );
    const mid = from.clone().lerp(to, 0.5);
    part(new T.CylinderGeometry(tip, radius, delta.length(), 9).applyMatrix4(m), mat, mid.x, mid.y, mid.z);
  }
  function finish(group: T.Group) {
    for (const [material, pieces] of assemblies) {
      const object = new T.Mesh(mergeGeometries(pieces), material);
      object.castShadow = object.receiveShadow = true;
      group.add(object);
      for (const part of pieces) part.dispose();
    }
  }
  return { pivot, part, box, turned, rod, finish };
}

type Shop = ReturnType<typeof workshop>;
function quill(shop: Shop, brass: Finish, ink: Finish) {
  const shaft = new T.MeshStandardMaterial({ color: 0xb89259, roughness: 0.69 });
  const plume = new T.MeshStandardMaterial({
    color: 0xf3e8d2,
    emissive: 0x594630,
    side: T.DoubleSide,
    roughness: 0.84
  });
  shop.pivot(-0.269, surface, -0.107, -0.13);
  shop.turned(
    ink,
    0,
    0,
    0,
    [
      [0, 0],
      [0.042, 0],
      [0.046, 0.007],
      [0.045, 0.039],
      [0.036, 0.05],
      [0.021, 0.054],
      [0.021, 0.068],
      [0.025, 0.073],
      [0.021, 0.078],
      [0.016, 0.078],
      [0.016, 0.054],
      [0, 0.055]
    ],
    10
  );
  for (const h of [0.006, 0.033, 0.069])
    shop.turned(
      brass,
      0,
      h,
      0,
      [
        [0.039, 0],
        [0.046, 0],
        [0.047, 0.004],
        [0.045, 0.006],
        [0.042, 0.006]
      ].map(([r, y]) => [r * (h > 0.06 ? 0.53 : 1), y]),
      10
    );
  const base = v(0, 0.055, 0);
  const point = (t: number) =>
    base.clone().add(v(-0.017 * t + 0.052 * t * t, 0.185 * t - 0.028 * t * t, -0.093 * t + 0.031 * t * t));
  shop.rod(shaft, base, point(0.34), 0.0025, 0.002);
  const noise = sequence(136);
  for (let j = 0; j < 20; j++) {
    const t = 0.34 + 0.033 * j;
    shop.rod(shaft, point(t), point(t + 0.033), 0.0023 - 0.0019 * t);
  }
  for (const s of [-1, 1]) {
    const points: number[] = [],
      tex: number[] = [];
    for (let i = 0; i < 102; i++) {
      const t = i / 102;
      const corner = (a: number, edge: boolean) => {
        const side = Math.pow(Math.max(0, Math.sin(a * Math.PI)), 0.6);
        const u = 0.34 + 0.66 * a;
        const w = edge ? side * (0.026 + 0.005 * s) * s * (0.9 + 0.14 * noise()) : 0;
        const p = point(u + (edge ? 0.085 * side : 0)).add(v(w * 0.95, w * -0.21, w * s * 0.31));
        points.push(p.x, p.y, p.z);
        tex.push(a, Number(edge));
      };
      const b = t + (i % 19 === 0 ? 0.19 : 0.93) / 102;
      corner(t, false);
      corner(t, true);
      corner(b, true);
      corner(t, false);
      corner(b, true);
      corner(b, false);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(tex, 2));
    geo.computeVertexNormals();
    shop.part(geo, plume);
  }
}

function candlestick(shop: Shop, brass: Finish, ink: Finish) {
  const wax = new T.MeshStandardMaterial({ color: 0xf6e4b4, emissive: 0x6b3713, roughness: 0.71 });
  shop.pivot(candle.x, surface, candle.z);
  shop.turned(brass, 0, 0, 0, [
    [0, 0],
    [0.068, 0],
    [0.069, 0.009],
    [0.064, 0.012],
    [0.055, 0.008],
    [0.036, 0.008],
    [0.03, 0.012],
    [0.018, 0.016],
    [0.013, 0.021],
    [0.012, 0.035],
    [0.021, 0.04],
    [0.022, 0.044],
    [0.018, 0.048],
    [0.012, 0.049],
    [0.015, 0.058],
    [0.032, 0.062],
    [0.037, 0.069],
    [0.038, 0.074],
    [0.027, 0.072],
    [0, 0.074]
  ]);
  shop.turned(wax, 0, 0.07, 0, [
    [0, 0],
    [0.028, 0],
    [0.028, 0.115],
    [0.028, 0.123],
    [0.026, 0.128],
    [0.017, 0.127],
    [0.009, 0.121],
    [0, 0.121]
  ]);
  const r = sequence(78);
  for (let j = 0; j < 13; j++) {
    const a = 2 * Math.PI * r(),
      x = 0.027 * Math.cos(a),
      z = 0.027 * Math.sin(a);
    const h = 0.009 + 0.057 * r();
    const w = 0.0012 + 0.0027 * r();
    shop.rod(wax, v(x, 0.195 - h, z), v(x, 0.196, z), w * 0.61, w);
    shop.part(new T.SphereGeometry(w * 0.82, 9, 6), wax, x, 0.195 - h, z);
  }
  shop.rod(ink, v(0, 0.19, 0), v(0.003, 0.207, 0.003), 0.0016);
}

function binding(shop: Shop, paper: Finish, lining: Finish, leather: Finish, brass: Finish, print: Finish) {
  shop.pivot(-0.009, surface + 0.001, 0.048, -0.087);
  shop.box(leather, 0, 0.006, 0, 0.473, 0.012, 0.326, 0.005);
  shop.box(paper, 0, 0.024, 0, 0.455, 0.024, 0.312, 0.002);
  // The flyleaves meet at the fold and curl up over the sewn signatures.
  for (const s of [-1, 1]) {
    shop.box(leather, s * 0.012, 0.009, 0, 0.003, 0.012, 0.328, 0.001);
    for (const z of [-1, 1]) {
      shop.box(brass, s * 0.217, 0.007, z * 0.161, 0.036, 0.014, 0.006, 0.002);
      shop.box(brass, s * 0.234, 0.007, z * 0.146, 0.006, 0.014, 0.03, 0.002);
    }
    for (let i = 0; i < 5; i++) {
      shop.box(lining, 0, 0.015 + i * 0.004, s * 0.156, 0.449, 0.00047, 0.00064);
      shop.box(lining, s * 0.228, 0.015 + i * 0.004, 0, 0.0005, 0.00047, 0.305);
    }
    const curve = (x: number) => 0.036 + 0.017 * Math.sin(Math.pow(x, 0.67) * Math.PI);
    for (let i = 0; i < 3; i++) {
      const top = i === 2;
      const geo = new T.PlaneGeometry(0.228, 0.313, 24, 5).rotateX(-Math.PI / 2);
      const p = geo.attributes.position,
        uv = geo.attributes.uv;
      for (let j = 0; j < p.count; j++) {
        const u = s === 1 ? uv.getX(j) : 1 - uv.getX(j);
        const z = p.getZ(j);
        const h = curve(u) + 0.002 * i + 0.002 * Math.sin(u * 4 + z * 17) * u;
        p.setXYZ(j, s * (0.228 - i * 0.0012) * u, h, z * (1 - i * 0.003));
        uv.setX(j, 0.5 + s * 0.5 * u);
      }
      geo.computeVertexNormals();
      shop.part(geo, top ? print : paper);
    }
    // Close the exposed page blocks at the head and foot.
    for (const z of [-0.155, 0.155]) {
      const edge = new T.PlaneGeometry(1, 1, 24, 1);
      const p = edge.attributes.position,
        uv = edge.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const u = uv.getX(i);
        p.setXYZ(i, s * u * 0.227, uv.getY(i) === 1 ? curve(u) + 0.001 : 0.033, z);
      }
      edge.computeVertexNormals();
      shop.part(edge, paper);
    }
  }
  const ribbon = new T.MeshStandardMaterial({ color: 0x9d241a, roughness: 0.55, side: T.DoubleSide });
  const path: number[][] = [
    [0.007, 0.036, 0.068],
    [0.007, 0.036, 0.156],
    [0.015, 0.036, 0.163],
    [0.025, 0.016, 0.17],
    [0.036, 0.002, 0.193],
    [0.061, 0.003, 0.252]
  ];
  const geo = new T.PlaneGeometry(1, 1, 1, path.length - 1);
  for (const [j, [x, y, z]] of path.entries()) {
    geo.attributes.position.setXYZ(j * 2, x - 0.008, y, z);
    geo.attributes.position.setXYZ(j * 2 + 1, x + 0.008, y, z - 0.003);
  }
  geo.computeVertexNormals();
  shop.part(geo, ribbon);
  // A chased brass weight keeps the short tail flat against the desk.
  shop.turned(
    brass,
    0.059,
    0.002,
    0.244,
    [
      [0, 0],
      [0.014, 0],
      [0.014, 0.004],
      [0.012, 0.006],
      [0.011, 0.004],
      [0, 0.004]
    ],
    10
  );
  shop.box(leather, 0.059, 0.006, 0.244, 0.014, 0.001, 0.014, 0.0004);
  shop.part(new T.BoxGeometry(0.009, 0.001, 0.009).rotateY(Math.PI * 0.25), brass, 0.059, 0.0068, 0.244);
}

export function writingDesk(timber: T.Texture) {
  const group = new T.Group(),
    book = pages(),
    shop = workshop();
  const brass = bronze();
  const wood = new T.MeshStandardMaterial({
    map: timber,
    color: 0xc57a52,
    bumpMap: timber,
    bumpScale: 0.0014,
    roughness: 0.55
  });
  const leather = new T.MeshStandardMaterial({ color: 0x512016, map: timber, roughness: 0.5 });
  const navy = new T.MeshStandardMaterial({ color: 0x1f3037, roughness: 0.44 });
  const paper = new T.MeshStandardMaterial({ color: 0xc9a16a, side: T.DoubleSide, roughness: 0.9 });
  const lining = new T.MeshStandardMaterial({ color: 0x724b22, roughness: 0.93 });
  const ink = new T.MeshStandardMaterial({ color: 0x12121c, metalness: 0.23, roughness: 0.18 });
  shop.box(wood, 0, surface - 0.06, 0, 1.87, 0.11, 1.05, 0.007);
  for (let i = -2; i <= 2; i++) {
    shop.box(wood, 0, surface - 0.009, i * 0.21, 1.87, 0.018, 0.209, 0.0018);
  }
  shop.box(wood, 0, 0.748, 0, 1.72, 0.23, 0.93, 0.009);
  for (const s of [-1, 1]) {
    for (const z of [-1, 1]) {
      shop.box(wood, s * 0.787, 0.377, z * 0.435, 0.107, 0.8, 0.107, 0.008);
      shop.box(brass, s * 0.787, 0.114, z * 0.435, 0.113, 0.031, 0.113, 0.003);
      shop.box(brass, s * 0.876, surface - 0.031, z * 0.523, 0.115, 0.054, 0.008, 0.002);
    }
    shop.box(wood, s * 0.787, 0.19, 0, 0.083, 0.085, 0.806);
    shop.box(brass, s * 0.783, 0.725, 0.464, 0.053, 0.043, 0.019, 0.008);
  }
  shop.box(wood, 0, 0.254, 0, 1.54, 0.073, 0.084);
  for (const [x, z, level, yaw] of [
    [-0.541, -0.17, 0, -0.15],
    [-0.554, -0.169, 1, 0.126],
    [0.501, 0.076, 0, 0.27],
    [0.529, 0.062, 1, -0.064]
  ]) {
    shop.pivot(x, surface + 0.063 * level, z, yaw);
    shop.box(paper, 0, 0.031, 0, 0.243, 0.045, 0.348, 0.002);
    for (const y of [0.004, 0.058]) {
      shop.box(level ? navy : leather, 0, y, 0, 0.264, 0.009, 0.365, 0.003);
      for (const s of [-1, 1]) {
        shop.box(brass, 0.116, y, s * 0.181, 0.034, 0.01, 0.005, 0.001);
        shop.box(brass, 0, y + 0.0046, s * 0.154, 0.216, 0.0003, 0.0013);
        shop.box(brass, s * 0.107, y + 0.0046, 0, 0.0013, 0.0003, 0.309);
      }
    }
    shop.box(level ? navy : leather, -0.123, 0.031, 0, 0.02, 0.06, 0.362, 0.01);
    for (let i = 0; i < 5; i++) shop.box(brass, -0.123, 0.032, -0.144 + i * 0.072, 0.023, 0.063, 0.006, 0.002);
  }
  binding(shop, paper, lining, leather, brass, book.material);
  candlestick(shop, brass, ink);
  quill(shop, brass, ink);
  shop.finish(group);
  return { group, open: book.open };
}

export function halo(size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const p = canvas.getContext('2d')!;
  const aura = p.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, alpha] of [
    [0, 1],
    [0.08, 0.65],
    [0.215, 0.25],
    [0.46, 0.08],
    [0.73, 0.021],
    [1, 0]
  ])
    aura.addColorStop(at, 'rgba(255,255,255,' + alpha + ')');
  p.fillStyle = aura;
  p.fillRect(0, 0, 128, 128);
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map: new T.CanvasTexture(canvas),
      color: 0xffa640,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false
    })
  );
  sprite.scale.setScalar(size);
  return sprite;
}
