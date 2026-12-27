import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';

import { serve } from './serve.mjs';

const remote = process.argv[2];
const site = remote ? { url: remote } : await serve();
const origin = new URL(site.url).origin;
const base = '/the-challenges';
const dir = 'showcase/release';
const robots = 'noindex, nofollow, noarchive';
const sha = data => createHash('sha256').update(data).digest('hex');
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter(file => file.isFile() && !file.name.startsWith('.'))
  .map(file => file.parentPath.slice(4) + '/' + file.name)
  .sort();
const proof = [];
const problems = [];
const types = {
  '.html': /text\/html/,
  '.css': /text\/css/,
  '.mjs': /javascript/,
  '.woff2': /font\/woff2/,
  '.webp': /image\/webp/,
  '.mp3': /audio\/mpeg/,
  '.glb': /model\/gltf-binary|application\/octet-stream/,
  '.svg': /image\/svg\+xml/,
  '.txt': /text\/plain/,
  '.bin': /application\/octet-stream/
};

async function inspect(path, expected = path) {
  try {
    const target = new URL(path, origin);
    const response = await fetch(target, { redirect: 'manual', signal: AbortSignal.timeout(25000) });
    const get = name => response.headers.get(name) ?? '';
    const body = Buffer.from(await response.arrayBuffer());
    const result = {
      path,
      status: response.status,
      location: get('location'),
      mime: get('content-type'),
      robots: get('x-robots-tag'),
      cache: get('cache-control'),
      bytes: body.length,
      hash: sha(body)
    };
    proof.push(result);
    assert.equal(response.status, 200, 'HTTP ' + response.status + ' ' + result.location);
    assert.equal(result.location, '', 'unexpected redirect');
    for (const rule of robots.split(', '))
      assert.ok(
        result.robots.toLowerCase().split(/,\s*/).includes(rule),
        'missing ' + rule + ' (' + result.robots + ')'
      );
    assert.match(result.mime, types[extname(expected)]);
    const local = readFileSync('dist' + expected);
    assert.equal(result.hash, sha(local), 'body differs from the build');
    if (expected === base + '.html') {
      const html = body.toString();
      for (const tag of ['robots', 'googlebot'])
        assert.ok(html.includes('<meta name="' + tag + '" content="' + robots + '">'));
      assert.doesNotMatch(html, /http-equiv=["']?refresh/i);
    }
    if (path.startsWith('/assets/the-challenges/build/')) {
      assert.match(result.cache, /immutable/);
      assert.match(result.cache, /max-age=31536000/);
    }
  } catch (e) {
    problems.push({ path, error: e.message + (e.cause ? ' ' + e.cause.message : '') });
  }
}

try {
  if (remote) assert.equal(new URL(remote).protocol, 'https:');
  const assets = files.filter(f => f !== base + '.html');
  assert.ok(assets.every(a => a.startsWith('/assets/the-challenges/')) && assets.length > 100);
  await inspect(base, base + '.html');
  if (problems.length === 0) {
    // The domain owns both spellings. A standalone clean-URL origin serves only the destination.
    if (!remote || new URL(remote).hostname === 'krishvmehta.com') await inspect(base + '/', base + '.html');
    let i = 0;
    await Promise.all(
      Array.from({ length: 5 }, async () => {
        while (i < assets.length) await inspect(assets[i++]);
      })
    );
    await inspect(base, base + '.html');
  }
  const summary = {
    url: origin + base,
    at: new Date().toISOString(),
    assets: proof.filter(p => p.path.startsWith('/assets/')).length,
    checks: proof.length,
    bytes: proof.reduce((n, p) => n + p.bytes, 0),
    failures: problems.length
  };
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    dir + '/' + new URL(site.url).hostname + '.json',
    JSON.stringify({ summary, problems, proof: proof.sort((a, b) => a.path.localeCompare(b.path)) }, null, 2) + '\n'
  );
  console.log(summary);
  if (problems.length) {
    console.error(problems.slice(0, 6));
    process.exitCode = 1;
  }
} finally {
  site.server?.close();
}
