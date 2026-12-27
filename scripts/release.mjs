import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const destination = 'dist/assets/the-challenges';
const page = readFileSync('dist/index.html', 'utf8');
for (const tag of ['robots', 'googlebot']) {
  assert.ok(page.includes('<meta name="' + tag + '" content="noindex, nofollow, noarchive">'));
}
for (const [, url] of page.matchAll(/(?:src|href)="([^"]+)"/g)) {
  assert.ok(url.startsWith('/assets/the-challenges/'), url);
}
assert.deepEqual(readdirSync('dist').sort(), ['build', 'index.html']);
const builds = readdirSync('dist/build');
for (const name of builds) assert.match(name, /^[\w.-]+-[\w-]{8,}\.(mjs|css|woff2|webp|bin|mp3|svg|txt)$/);
mkdirSync(destination, { recursive: true });
renameSync('dist/build', destination + '/build');
renameSync('dist/index.html', 'dist/the-challenges.html');
let count = 0;
for (const item of readdirSync('public', { recursive: true, withFileTypes: true })) {
  const source = join(item.parentPath, item.name);
  if (item.isDirectory() || item.name === '.DS_Store') continue;
  const key = relative('public', source);
  assert.ok(item.isFile() && !item.isSymbolicLink());
  assert.match(key, /^(?:(?:rider|hall|ascent|sounds)\/[\w/-]+\.(?:glb|bin|webp|mp3|ogg|wav|m4a|jpg|png|svg)|mark\.svg|credits\.txt)$/);
  const target = join(destination, key);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
  count++;
}
console.log('Packaged /the-challenges with', builds.length, 'versioned files and', count, 'local assets.');
