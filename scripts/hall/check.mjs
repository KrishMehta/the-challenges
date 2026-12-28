import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { out } from './assets.mjs';

const read = name => readFileSync(join(out, name));
const faces = [];
const data = read('cadets.bin');
let offset = 0;
for (let i = 0; i < 4; i++) {
  const vertices = data.readUInt32LE(offset),
    indices = data.readUInt32LE(offset + 4);
  assert(vertices > 0 && vertices <= 8000 && indices > 0 && indices <= 24000 && indices % 3 === 0, 'cadet geometry');
  faces.push(indices / 3);
  offset += 8;
  for (let j = 0; j < vertices; j++, offset += 16) {
    assert(data[offset + 12] < 16 && data[offset + 13] < 16, 'cadet joint');
    assert(data[offset + 14] >= 127 && data[offset + 15] <= 2, 'cadet weight and dye');
    const len = Math.hypot(data[offset + 6] - 127, data[offset + 7] - 127, data[offset + 8] - 127);
    assert(Math.abs(len - 127) < 2, 'cadet normal');
  }
  for (let j = 0; j < indices; j++, offset += 2) assert(data.readUInt16LE(offset) < vertices, 'cadet vertex index');
}
assert.equal(offset, data.length, 'cadet data length');
assert(faces[0] > faces[2] && faces[1] > faces[3], 'cadet detail levels');
assert.equal(read('alps.bin').length, 3 * 33 * 129 * 2, 'relief grid');

function webp(name, width, height) {
  const bytes = read(name + '.webp');
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', name);
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, name);
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', name);
  if (bytes.toString('ascii', 12, 16) === 'VP8X') {
    assert.equal(bytes.readUIntLE(24, 3) + 1, width, name);
    assert.equal(bytes.readUIntLE(27, 3) + 1, height, name);
  } else {
    assert.equal(bytes.toString('ascii', 12, 16), 'VP8 ', name);
    assert.equal(bytes.readUInt16LE(26) & 0x3fff, width, name);
    assert.equal(bytes.readUInt16LE(28) & 0x3fff, height, name);
  }
}
webp('hall', 1024, 512);
webp('timber', 1024, 1024);
for (const name of ['stone-low', 'granite-low']) webp(name, 512, 512);
for (const name of ['leather', 'leather-n']) webp(name, 2048, 2048);
webp('standard', 512, 1024);
for (const sector of [5, 0, 1]) webp('ridge' + sector, 768, 576);
console.log(
  'Checked nine hall textures, the preview atlas, three relief sectors and four cadet meshes with',
  faces.join(', '),
  'triangles.'
);
