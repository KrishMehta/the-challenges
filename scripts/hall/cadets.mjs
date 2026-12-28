// Bake distant cadets from the supplied heads and sparring uniforms.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Vector3, Quaternion, Euler } from 'three';
import { MeshoptDecoder, MeshoptSimplifier as M } from 'meshoptimizer';
import { riders, save } from './assets.mjs';
import { groom } from './groom.mjs';

await Promise.all([MeshoptDecoder.ready, M.ready]);

// The low cuts use unsigned 16-bit indices and four-byte skin weights.
function asset(name) {
  const raw = readFileSync(join(riders, name + '-low.glb')),
    n = raw.readUInt32LE(12);
  const json = JSON.parse(raw.toString('utf8', 20, n + 20));
  const source = raw.subarray(n + 28);
  function attr(id, type) {
    const { bufferView: index } = json.accessors[id];
    const c = json.bufferViews[index].extensions.EXT_meshopt_compression;
    const data = new Uint8Array(c.count * c.byteStride);
    MeshoptDecoder.decodeGltfBuffer(
      data,
      c.count,
      c.byteStride,
      source.subarray(c.byteOffset, c.byteOffset + c.byteLength),
      c.mode,
      c.filter
    );
    return new type(data.buffer);
  }
  return mesh => {
    const { indices, attributes: a } = json.meshes.find(m => m.name === mesh).primitives[0];
    return {
      indices: Uint32Array.from(attr(indices, Uint16Array)),
      p: attr(a.POSITION, Float32Array),
      n: attr(a.NORMAL, Int8Array),
      c: attr(a.COLOR_0, Uint16Array),
      uv: attr(a.TEXCOORD_0, Uint16Array),
      j: attr(a.JOINTS_0, Uint8Array),
      w: attr(a.WEIGHTS_0, Uint8Array)
    };
  };
}

// Source joint number to reduced palette slot. Keep this in step with stance.ts.
const table = [
  0, 1, 1, 15, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 3, 4, 5, 5, 5, 5, 6, 7, 8, 8, 0, 1, 9, 10, 11, 11, 11, 11, 12, 13, 14,
  14, 0, 3, 3, 4, 5, 9, 9, 10, 11
];
const cap = x => Math.min(255, Math.round(Math.max(0, x)));

function sample(map) {
  const data = execFileSync('dwebp', ['-quiet', join(riders, map + '.webp'), '-ppm', '-o', '-'], {
    maxBuffer: 2000000
  });
  const [, w, h] = data.toString('ascii', 0, 48).match(/^P6\s+(\d+)\s+(\d+)/);
  const start = data.length - 3 * w * h;
  return (u, v) => {
    const col = Math.max(0, Math.min(+w - 1, ~~(u * w))),
      row = Math.max(0, Math.min(+h - 1, ~~(v * h)));
    const j = start + 3 * (row * w + col);
    return [data[j], data[j + 1], data[j + 2]];
  };
}

const leather = sample('hide-low');

// Stabilize the distant silhouettes by folding the fingers in bind space.
// The reduced skeleton keeps each wrist mobile without a separate finger solve.
function curl(mesh, male, amount) {
  const { p, n, w, j } = mesh;
  const parts = {};
  for (const s of [-1, 1]) {
    const off = s > 0 ? 30 : 18;
    const wrist = (male ? 0.198 : 0.18) + 0.2373833;
    const finger = new Vector3(s * (wrist + 0.0374383), 0.815151, 0.003);
    const tip = new Vector3(-s * 0.0006707, -0.0282232, 0.006);
    const thumb = new Vector3(s * (wrist + 0.0088103), 0.8494065, -0.04);
    const q = new Quaternion().setFromEuler(new Euler(0.02, 0, -0.97 * s * amount, 'YXZ'));
    parts[off] = [finger, finger, q];
    parts[off + 1] = [
      tip.clone().add(finger),
      tip.clone().applyQuaternion(q).add(finger),
      q.clone().multiply(new Quaternion().setFromEuler(new Euler(0, 0, -1.22 * s * amount)))
    ];
    parts[off + 2] = [
      thumb,
      thumb,
      new Quaternion().setFromEuler(new Euler(-0.1 * amount, s * 0.55 * amount, -s * 1.08 * amount, 'YXZ'))
    ];
  }
  const v = new Vector3(),
    norm = new Vector3(),
    out = new Vector3(),
    outn = new Vector3();
  for (let i = 0; i < p.length / 3; i++) {
    if (p[i * 3 + 1] > 0.95 || Math.abs(p[i * 3]) < 0.32) continue;
    out.setScalar(0);
    outn.setScalar(0);
    for (let b = 0; b < 4; b++) {
      const weight = w[4 * i + b] / 255;
      if (!weight) continue;
      const part = parts[j[4 * i + b]];
      v.fromArray(p, 3 * i);
      norm.fromArray(n, 4 * i);
      if (part) {
        const [from, to, rotation] = part;
        v.sub(from).applyQuaternion(rotation).add(to);
        norm.applyQuaternion(rotation);
      }
      out.addScaledVector(v, weight);
      outn.addScaledVector(norm, weight);
    }
    out.toArray(p, 3 * i);
    outn
      .normalize()
      .multiplyScalar(127)
      .toArray(n, 4 * i);
  }
}

function build(male, far) {
  const face = sample(male ? 'face-4-low' : 'face-1-low');
  const eyes = sample(male ? 'eyes-4' : 'eyes-1');
  const verts = [],
    tris = [],
    out = [];
  const body = asset('uniform-' + (male ? 'm' : 'f'));
  const head = asset(male ? 'head-4' : 'head-1');
  const skull = head('Face');
  function add(mesh, part, count) {
    if (part === 'Uniform') curl(mesh, male, far ? 0.94 : 0.72);
    const { p, n, c, uv, j, w, indices } = mesh;
    let result = Uint32Array.from(indices);
    if (count && result.length > count * 3) {
      const attr = new Float32Array(p.length);
      for (let i = 0; i < p.length / 3; i++) for (let k = 0; k < 3; k++) attr[i * 3 + k] = n[i * 4 + k] / 127;
      result = M.simplifyWithAttributes(indices, p, 3, attr, 3, [0.009, 0.009, 0.009], null, 3 * count, 0.11, [
        'Prune',
        'Permissive',
        'RegularizeLight'
      ])[0];
    }
    const [remap, size] = M.compactMesh(result);
    const offset = verts.length / 16;
    const buf = Buffer.alloc(size * 16);
    for (const t of result) tris.push(t + offset);
    for (let i = 0; i < remap.length; i++) {
      if (remap[i] === 4294967295) continue;
      const at = remap[i] * 16;
      // Keep the strongest two contributions after merging finger, toe
      // and clothing joints. Store the first share in a single byte.
      const bones = {};
      for (let b = 0; b < 4; b++)
        if (w[4 * i + b]) {
          const k = table[j[4 * i + b]];
          bones[k] = (bones[k] || 0) + w[4 * i + b];
        }
      const order = Object.entries(bones).sort((a, b) => b[1] - a[1]),
        a = order[0],
        b = order[1] || [0, 0];
      buf[at + 12] = a[0];
      buf[at + 13] = b[0];
      buf[at + 14] = cap((255 * a[1]) / (a[1] + b[1]));
      let x = p[i * 3],
        y = p[i * 3 + 1],
        z = p[i * 3 + 2],
        col = c && [0, 1, 2].map(k => Math.sqrt(c[i * 4 + k] / 65535) * 255);
      const u = uv[i * 2] / 65535,
        v = uv[i * 2 + 1] / 65535;
      let id = 0;
      if (['Face', 'Eyes', 'Brow', 'Hair'].includes(part)) {
        const cheek = Math.max(0, Math.min(1, (y - 1.48) / 0.1));
        x *= 1 + (male ? -0.047 : 0.044) * cheek;
        z *= 1 + (male ? 0.014 : -0.056) * cheek;
      }
      if (part === 'Face') {
        const lip = Math.exp(-((y - (male ? 1.568 : 1.589)) ** 2 / 0.000046 + (x * x) / 0.0012));
        const orbit = Math.exp(-((y - (male ? 1.644 : 1.658)) ** 2 / 0.0004 + (Math.abs(x) - 0.031) ** 2 / 0.00055));
        const light =
          0.94 + 0.08 * Math.max(-1, Math.min(1, (y - 1.54) * 17)) - (z < -0.072 ? 0.16 * lip + 0.19 * orbit : 0);
        const shade = face(u, v);
        col = [197, 123, 86].map((v, i) => light * (0.49 * v + 0.51 * (male ? 0.86 : 1.43) * shade[i]));
        id = 1;
        if (y < 1.51) col = [161, 110, 88];
      } else if (part === 'Hair') {
        const f = uv[i * 2];
        col = [f * 85, f * 62, f * 43];
        id = 2;
      } else if (part === 'Eyes') {
        col = eyes(u, v).map(v => 0.82 * v + 5);
      } else if (part === 'Brow') {
        // Opaque cards need a slimmer profile and soft ends at this scale.
        const arch = (male ? 1.65 : 1.671) + 0.003 * Math.sin(Math.abs(x) * 82 - 1.3);
        y += (arch - y) * 0.4;
        const end = Math.min(1, ((Math.abs(x) - 0.031) / 0.026) ** 2);
        col = [88 + 92 * end, 62 + 59 * end, 42 + 47 * end];
      } else if (
        Math.abs(x) > 0.298 &&
        y < 0.941 &&
        part === 'Uniform' &&
        (Number(a[0]) === 5 || Number(a[0]) === 11)
      ) {
        // Worn brown practice gloves and a darker wrapped wrist.
        const knuckle = 0.77 + 0.31 * ((n[4 * i] * Math.sign(x)) / 127);
        col = (y > 0.88 ? [71, 58, 41] : [113, 77, 60]).map(v => v * knuckle);
      } else {
        const gain = u > 0.5 && v < 0.25 ? 1.14 : 0.91;
        const tex = leather(u, v);
        col = col.map((v, i) => v * gain * (0.35 + (0.66 * tex[i]) / 255));
        if (u > 0.5 && v > 0.5 && y > 1.12) col = [66, 56, 41];
        if (y > 1.02 && y < 1.08 && Math.abs(x) < 0.22) col = [87, 63, 45];
      }
      for (let k = 0; k < 3; k++) {
        buf.writeInt16LE(Math.round([x, y, z][k] * 16000), at + 2 * k);
        buf[at + k + 6] = n[i * 4 + k] + 127;
        buf[at + k + 9] = cap(col[k]);
      }
      buf[at + 15] = id;
    }

    verts.push(...buf);
  }
  add(body('Uniform'), 'Uniform', far ? 980 : 3530);
  add(body(male ? 'Kit2' : 'Kit1'), 'Kit', far ? 232 : 931);
  // Keep the eyelids, cornea and lip loops intact in the first rank.
  add(skull, 'Face', far ? 363 : 0);
  add(head('Eyes'), 'Eyes', far ? 64 : 0);
  add(head('Brow'), 'Brow', far ? 29 : 0);
  add(groom(skull, male, far), 'Hair', 0);
  const header = Buffer.alloc(8);
  header.writeUInt32LE(verts.length / 16, 0);
  header.writeUInt32LE(tris.length, 4);
  out.push(header, Buffer.from(verts), Buffer.from(new Uint16Array(tris).buffer));
  return Buffer.concat(out);
}

// The reader consumes near fitted, near broad, far fitted, then far broad.
save('cadets.bin', Buffer.concat([build(false, false), build(true, false), build(false, true), build(true, true)]));
