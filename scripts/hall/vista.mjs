import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { save } from './assets.mjs';

if (!process.argv[2]) throw new Error('Pass the path to the supplied the-gauntlet directory.');
const reference = resolve(process.argv[2], 'public');
const source = readFileSync(join(reference, 'world', 'relief.bin'));
if (source.length !== 6 * 129 * 257 * 2) throw new Error('Expected six sectors of the supplied radial relief.');

// Downsample the three visible sectors without dropping their shared edges.
// Alpine terrain adapted from swissALTI3D, ©swisstopo.
const output = Buffer.alloc(3 * 33 * 129 * 2);
let offset = 0;
for (const sector of [5, 0, 1]) {
  for (let row = 0; row <= 128; row += 4) {
    for (let col = 0; col <= 256; col += 2) {
      const index = ((sector * 129 + row) * 257 + col) * 2;
      offset = output.writeInt16LE(source.readInt16LE(index), offset);
    }
  }
}
save('alps.bin', output);
for (const name of ['ridge5.webp', 'ridge0.webp', 'ridge1.webp'])
  save(name, readFileSync(join(reference, 'world', name)));
for (const name of ['granite-low.webp', 'stone-low.webp', 'timber.webp'])
  save(name, readFileSync(join(reference, 'materials', name)));
