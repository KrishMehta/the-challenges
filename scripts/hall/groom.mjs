// The close-up hair cards need opacity maps. For a group seen from the
// aisle, sweep a solid silhouette over each supplied head and bake the
// parting, nape and wisps into the vertex colours.
import { MathUtils, Ray, Vector3 } from 'three';

const { PI, cos, sin, abs, exp } = Math;
const { smoothstep } = MathUtils;

export function groom(face, broad, far) {
  const points = [],
    normals = [],
    dyes = [],
    indices = [];
  const centre = new Vector3(0, broad ? 1.65 : 1.655, broad ? -0.042 : -0.033);
  const ray = new Ray(centre),
    hit = new Vector3();
  const head = [];
  for (let i = 0; i < face.p.length; i += 3) head.push(new Vector3().fromArray(face.p, i));
  function radius(direction) {
    ray.direction.copy(direction);
    const ids = face.indices;
    for (let i = 0; i < ids.length; i += 3) {
      if (ray.intersectTriangle(head[ids[i]], head[ids[i + 1]], head[ids[i + 2]], false, hit))
        return hit.distanceTo(centre);
    }
    return 0.092;
  }
  function vertex(point, normal, tone) {
    points.push(point.x, point.y, point.z);
    normals.push(...normal.normalize().multiplyScalar(127).toArray().map(Math.round), 0);
    dyes.push(tone, 0);
    return dyes.length / 2 - 1;
  }
  function connect(a, b) {
    for (let i = 1; i < a.length; i++) {
      if (a[i] !== a[i - 1]) indices.push(a[i - 1], a[i], b[i]);
      if (b[i] !== b[i - 1]) indices.push(a[i - 1], b[i], b[i - 1]);
    }
  }
  function shell(sides, rows, fn) {
    let prev = [];
    for (let j = 0; j <= rows; j++) {
      const row = [];
      for (let i = 0; i < sides; i++) row.push(fn((2 * PI * i) / sides, j / rows));
      row.push(row[0]);
      if (j > 0) connect(prev, row);
      prev = row;
    }
  }
  function crown(phi, t, extra = 0) {
    const az = abs(Math.atan2(sin(phi), cos(phi)));
    const sweep = 0.39 * (1 - t) ** 2;
    const cut =
      (broad ? 1.085 : 1.004) +
      0.039 * cos(6 * phi) +
      0.023 * sin(13 * phi) +
      0.64 * smoothstep(az, 0.63, 1.32) -
      0.25 * smoothstep(az, 1.3, 1.58) +
      0.77 * smoothstep(az, 1.77, 2.85);
    const edge = t > 1,
      theta = edge ? cut + 0.035 : t * cut;
    const v = new Vector3(sin(phi + sweep) * sin(theta), cos(theta), -cos(phi + sweep) * sin(theta));
    const part = exp(-((phi - (broad ? 0.47 : 0.042)) ** 2) * 129);
    const lift = (0.008 + (broad ? 0.011 : 0.007) * smoothstep(v.y, 0.05, 0.93)) * (1 - 0.36 * part);
    const ripple = sin(13 * phi + 0.27 * sin(3 * phi) + 1.95 * t);
    const r = radius(v) + (edge ? -0.014 : lift + 0.0016 * ripple * t + extra);
    const n = v.clone().multiply(new Vector3(1.19, 0.94, 0.88));
    n.x += 0.092 * ripple * t;
    if (t >= 1) n.y -= 0.36;
    return {
      p: centre.clone().addScaledVector(v, r),
      n,
      tone: edge ? 0.32 : 0.81 + 0.094 * ripple * t - 0.31 * part * t
    };
  }
  const top = crown(0, 0);
  const tip = vertex(top.p, top.n, 0.92);
  const rows = far ? 5 : 8;
  shell(far ? 14 : 32, rows, (phi, v) => {
    if (v === 0) return tip;
    const { p, n, tone } = crown(phi, (v * rows) / (rows - 1));
    return vertex(p, n, tone);
  });
  if (!broad) {
    // Pin the long cut clear of the collar.
    const top = vertex(new Vector3(0, 1.714, 0.086), new Vector3(0, 1, 0), 0.82);
    const bottom = vertex(new Vector3(0, 1.614, 0.086), new Vector3(0, -1, 0), 0.53);
    shell(far ? 7 : 14, far ? 4 : 6, (phi, t) => {
      if (t === 0) return top;
      if (t === 1) return bottom;
      const a = phi + 1.1 * t;
      const dir = new Vector3(sin(a) * sin(t * PI), cos(t * PI), cos(a) * sin(t * PI));
      const band = sin(phi * 6 + 5 * t);
      const pos = dir
        .clone()
        .multiplyScalar(0.061 + 0.003 * band)
        .multiply(new Vector3(1, 0.83, 0.87));
      pos.add(new Vector3(0, 1.664, 0.086));
      return vertex(pos, dir, 0.81 + 0.21 * band);
    });
    if (!far) {
      // Short escaping locks at the temples taper to points by the jaw.
      for (const s of [-1, 1]) {
        const root = crown(s * 0.84, 0.701).p;
        const end = new Vector3(s * 0.086, 1.583 + 0.014 * s, -0.069);
        let prev = [];
        for (let j = 0; j <= 6; j++) {
          const t = j / 6,
            wave = sin(PI * t);
          const row = [];
          for (let i = -1; i <= 1; i++) {
            const p = new Vector3().lerpVectors(root, end, t);
            p.x += s * (0.011 * wave + 0.006 * sin(t * 6.1));
            p.y += 0.013 * wave;
            p.z += 0.012 * wave + i * 0.011 * wave;
            if (i === 0) p.x += 0.006 * s * wave;
            row.push(vertex(p, new Vector3(s, 0.13 - 0.3 * t, i * 0.71 - 0.47), i === 0 ? 0.93 : 0.71));
          }
          if (j > 0) connect(prev, row);
          prev = row;
        }
      }
    }
  }
  // Ridge each lock down its centre. Bury both ends to avoid the loose
  // triangles that simplifying transparent strands can leave on the crown.
  const locks = far ? 3 : broad ? 15 : 10;
  for (let j = 0; j < locks; j++) {
    const phi = -1.23 + (2.48 * (j + 0.5)) / locks;
    const length = (broad ? 0.88 : 0.76) + 0.14 * sin(4.31 * j);
    const width = (broad ? 0.146 : 0.095) * (far ? 2.31 : 1);
    let prev = [];
    const segments = far ? 3 : 5;
    for (let k = 0; k <= segments; k++) {
      const f = k / segments;
      const row = [];
      for (let s = -1; s <= 1; s++) {
        if (s !== -1 && (k === 0 || k === segments)) {
          row.push(row[0]);
          continue;
        }
        const bulge = sin(PI * f);
        const turn = phi + 0.092 * sin(j + 2 * f) + (broad ? 0.43 : -0.23) * f;
        const h = bulge * (s ? 0.006 : 0.015) - 0.005;
        const { p, n } = crown(turn + s * width * bulge, length * f + 0.12, h);
        n.x += s * 0.3;
        row.push(vertex(p, n, (s ? 0.75 : 1.02) + 0.14 * sin(j * 2.78)));
      }
      if (k > 0) connect(prev, row);
      prev = row;
    }
  }
  const count = points.length / 3;
  return {
    p: points,
    n: normals,
    uv: dyes,
    indices,
    j: new Uint8Array(4 * count).fill(4),
    w: Uint8Array.from({ length: 4 * count }, (_, i) => (i % 4 === 0 ? 255 : 0))
  };
}
