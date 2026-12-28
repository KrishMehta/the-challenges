// Rebuild the opening and low-detail uniforms from the two full GLBs.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const root = process.argv[2] ?? fileURLToPath(new URL('../public/rider/', import.meta.url));

function reduce(doc, mesh, raw) {
  const prim = mesh.primitives[0];
  const id = prim.attributes;
  if (doc.accessors[prim.indices].componentType !== 5123 || prim.targets) throw Error('Unexpected ' + mesh.name);
  const index = new Uint16Array(raw[prim.indices]);
  const position = new Float32Array(raw[id.POSITION]);
  const normal = new Int8Array(raw[id.NORMAL]);
  const uv = new Uint16Array(raw[id.TEXCOORD_0]);
  const color = new Uint16Array(raw[id.COLOR_0]);
  const joints = new Uint8Array(raw[id.JOINTS_0]);
  const weights = new Uint8Array(raw[id.WEIGHTS_0]);
  const body = mesh.name === 'Uniform';

  // A straight finger in the bind pose still needs vertices at every hinge.
  // Include the three bending weights in the error metric for the hands.
  const digits = doc.skins[0].joints.map(j => ['Thumb', 'Fingers', 'Tips'].indexOf(doc.nodes[j].name.slice(0, -1)));
  const count = position.length / 3;
  const attrs = new Float32Array(count * 8);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) attrs[8 * i + k] = normal[4 * i + k] / 127;
    for (let k = 0; k < 2; k++) attrs[8 * i + 3 + k] = uv[2 * i + k] / 65535;
    for (let j = 4 * i; j < 4 * i + 4; j++) {
      const k = digits[joints[j]];
      if (k >= 0) attrs[8 * i + 5 + k] = weights[j] / 255;
    }
  }

  // Each closed strip in the workshop starts at the padded corner of an
  // atlas tile. Keep aligned rings through the bevels and both sides of the
  // UV seam. Dropping a whole concealed row avoids collapsing its normals
  // onto the outer surface, which would flash white in the sun.
  const simple = [], hands = [], parts = [];
  function grid(start, base, width, rows, stride = 2) {
    const height = rows.at(-1) ?? 5; // skipped bindings have six rows
    const end = start + 6 * (width - 1) * height;
    const last = Math.max(...index.subarray(end - 3, end));
    if (last !== base + (height + 1) * width - 1) throw Error('Unexpected strip in ' + mesh.name);
    const flip = index[start] === base + width;
    const face = (a, b, c) => flip ? simple.push(c, b, a) : simple.push(a, b, c);
    for (let r = 1; r < rows.length; r++) {
      for (let x = 0; x < width - 1; x += stride) {
        const a = base + rows[r - 1] * width + x;
        const b = base + rows[r] * width + x;
        face(a, a + stride, b);
        face(a + stride, b + stride, b);
      }
    }
    return end;
  }
  const texel = value => Math.round(2048 * value / 65535);
  let rings = 0;
  for (let i = 0; i < index.length;) {
    const a = index[i], b = index[i + 1], c = index[i + 2];
    const base = Math.min(a, b, c);
    const width = Math.max(a, b, c) - base;
    const x = Math.abs(position[3 * base]), y = position[3 * base + 1];
    const u = texel(uv[2 * base]), v = texel(uv[2 * base + 1]);
    const belt = u === 3 && v === 1027;
    const wool = u === 1027 && v === 3;
    const leather = u === 3 && v === 3;
    if (!body && width === 27 && wool && x > 0.3) {
      // Shade the tape hem in place of its subpixel thread. Every seventh
      // strip is the inner lining where the hand meets the wraps.
      if (rings % 7 !== 0) {
        for (let j = base; j < base + width; j++) {
          for (let k = 0; k < 3; k++) color[4 * j + k] *= 0.45;
        }
      }
      i = grid(i, base, width, [0, 2, 5]);
      rings++;
    } else if (!body && width === 23 && x > 0.24 && (belt || (u === 3 && v === 1123))) {
      // Omit narrow bindings buried under the tape and rolled sleeve.
      i = grid(i, base, width, y > 0.97 && y < 1.11 ? [0, 2, 3, 5] : []);
    } else if (!body && width === 23 && wool && x > 0.22 && y > 1.18) {
      i = grid(i, base, width, [0, 2, 3, 5]); // squad armband
    } else if (!body && width === 15 && leather && x > 0.36) {
      i = grid(i, base, width, [0, 2, 4], 1); // flexible wrist gusset
    } else if (!body && width === 19 && wool && x > 0.3) {
      i = grid(i, base, width, [0, 3, 5, 7, 8, 9, 10]); // forearm lining
    } else if (mesh.name === 'Kit0' && width === 7 && leather && y > 1.04 && y < 1.09) {
      i = grid(i, base, width, [0, 1, 2, 3, 4, 5]); // rawhide lacing
    } else if (body && width === 27 && belt && y > 0.63 && y < 0.83) {
      i = grid(i, base, width, [0, 2, 3, 5], 1); // leather thigh bands
    } else if (body && width === 65 && x < 0.01 && y > 0.96 && y < 1.06 && (leather || belt)) {
      i = grid(i, base, width, leather ? [0, 1, 2, 4, 5, 6] : [0, 1, 2, 3, 4, 5]);
      rings++;
    } else {
      const thread = u < 1024 && v >= 1312 && v < 1360;
      if (body && x > 0.28 && u > 1024 && u < 1536 && v > 512 && v < 1024) hands.push(a, b, c);
      else if (!thread) parts.push(a, b, c);
      i += 3;
    }
  }
  if (rings !== (body ? 2 : 14)) throw Error('Missing belt or wrist strips in ' + mesh.name);

  function simplify(faces, target, bias, flags) {
    const [out] = MeshoptSimplifier.simplifyWithAttributes(
      Uint32Array.from(faces), position, 3, attrs, 8, bias, null, 3 * target, 0.049, flags
    );
    simple.push(...out);
  }
  const flags = ['RegularizeLight', 'PreserveFolds'];
  if (body) {
    simplify(hands, 2216, [0.0017, 0.0017, 0.0017, 0.001, 0.001, 0.009, 0.009, 0.009], ['LockBorder', ...flags]);
  }
  const budget = (body ? 10400 : 2260) - simple.length / 3;
  simplify(parts, budget, [0.0016, 0.0016, 0.0016, 0.004, 0.004, 0, 0, 0], ['Permissive', 'Prune', ...flags]);

  // Compact all attributes with the same map, including skin weights.
  const indices = Uint32Array.from(simple);
  const [remap, size] = MeshoptEncoder.reorderMesh(indices, true, true);
  if (size > 65535) throw Error('Too many vertices in ' + mesh.name);
  raw[prim.indices] = Uint16Array.from(indices).buffer;
  doc.accessors[prim.indices].count = indices.length;
  for (const attr of Object.values(id)) {
    const src = new Uint8Array(raw[attr]);
    const stride = doc.bufferViews[attr].byteStride;
    const dst = new Uint8Array(size * stride);
    for (let i = 0; i < remap.length; i++) {
      if (remap[i] === 0xffffffff) continue;
      dst.set(src.subarray(i * stride, (i + 1) * stride), remap[i] * stride);
    }
    raw[attr] = dst.buffer;
    const accessor = doc.accessors[attr];
    accessor.count = size;
    if (attr === id.POSITION) {
      const coords = new Float32Array(dst.buffer);
      accessor.min = [Infinity, Infinity, Infinity];
      accessor.max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < coords.length; i++) {
        const k = i % 3;
        accessor.min[k] = Math.min(accessor.min[k], coords[i]);
        accessor.max[k] = Math.max(accessor.max[k], coords[i]);
      }
    }
  }
}

// Retain the original GLB layout, skeleton and texture bindings. The workshop
// packs each accessor in a separate view with EXT_meshopt_compression.
function uniform(name) {
  const glb = readFileSync(join(root, name + '.glb'));
  const end = 20 + glb.readUInt32LE(12);
  const doc = JSON.parse(glb.subarray(20, end).toString());
  const bytes = glb.subarray(end + 8);
  const raw = doc.bufferViews.map(view => {
    const stream = view.extensions.EXT_meshopt_compression;
    const data = new Uint8Array(view.byteLength);
    const src = bytes.subarray(stream.byteOffset, stream.byteOffset + stream.byteLength);
    MeshoptDecoder.decodeGltfBuffer(data, stream.count, stream.byteStride, src, stream.mode);
    return data.buffer;
  });
  for (const mesh of doc.meshes) reduce(doc, mesh, raw);
  for (const image of doc.images) image.uri = image.uri.replace('.webp', '-low.webp');

  let cursor = 0, offset = 0;
  const chunks = [];
  for (const [i, view] of doc.bufferViews.entries()) {
    const stream = view.extensions.EXT_meshopt_compression;
    stream.count = doc.accessors[i].count;
    stream.byteOffset = cursor;
    view.byteOffset = offset;
    view.byteLength = raw[i].byteLength;
    const payload = MeshoptEncoder.encodeGltfBuffer(
      new Uint8Array(raw[i]), stream.count, stream.byteStride, stream.mode, 0
    );
    stream.byteLength = payload.byteLength;
    const pad = (-stream.byteLength) & 3;
    chunks.push(payload, Buffer.alloc(pad));
    cursor += stream.byteLength + pad;
    offset += view.byteLength + ((-view.byteLength) & 3);
  }
  doc.buffers[0].byteLength = cursor;
  doc.buffers[1].byteLength = offset;
  const json = Buffer.from(JSON.stringify(doc));
  const pad = Buffer.alloc((-json.length) & 3, 32);
  const length = json.length + pad.length;
  const words = (...values) => Buffer.from(Uint32Array.from(values).buffer);
  const output = Buffer.concat([
    words(0x46546c67, 2, 28 + length + cursor, length, 0x4e4f534a),
    json,
    pad,
    words(cursor, 0x004e4942),
    ...chunks
  ]);
  writeFileSync(join(root, name + '-low.glb'), output);
  console.log(name, output.length, 'bytes');
}

uniform('uniform-f');
uniform('uniform-m');
