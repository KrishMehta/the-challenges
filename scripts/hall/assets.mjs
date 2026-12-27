import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
export const riders = join(root, 'public', 'rider');
export const out = resolve(process.env.HALL_OUTPUT || join(root, 'public', 'hall'));

export function save(name, data) {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, name), data);
  console.log(name, data.length, 'bytes');
}
